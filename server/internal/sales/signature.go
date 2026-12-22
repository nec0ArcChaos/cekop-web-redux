package sales

import (
	"cmp"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"math/big"
	"slices"
	"strconv"
	"strings"
)

// The POS signs the sales of a day with ECDSA on P-256 and SHA-256, the way
// WebCrypto does it: the signature is r and s of 32 bytes each, one after the
// other.

var errNotACashierKey = errors.New("not a cashier key")

// SignedText is the text that the POS signs. It has to be made in exactly the
// same way as signedText in packages/excel/src/sales.ts.
func SignedText(file SalesFile) string {
	type line struct {
		code     string
		price    int64
		quantity int64
	}
	var items []line
	for _, item := range file.Items {
		at := slices.IndexFunc(items, func(one line) bool { return one.code == item.Code && one.price == item.Price })
		if at < 0 {
			items = append(items, line{code: item.Code, price: item.Price})
			at = len(items) - 1
		}
		items[at].quantity += int64(item.Quantity)
	}
	slices.SortFunc(items, func(a, b line) int {
		return cmp.Or(strings.Compare(a.code, b.code), cmp.Compare(a.price, b.price))
	})

	number := func(value *int64) string {
		if value == nil {
			return "-"
		}
		return strconv.FormatInt(*value, 10)
	}
	lines := []string{
		"cerita-kopi penjualan 1",
		"tanggal " + file.Date,
		"pesanan " + strconv.Itoa(int(file.Orders)),
		"total " + strconv.FormatInt(file.Total, 10),
		"diskon " + strconv.FormatInt(file.Discount, 10),
		"tunai " + strconv.FormatInt(file.Cash, 10),
		"qris " + strconv.FormatInt(file.QRIS, 10),
		"dibatalkan " + strconv.Itoa(int(file.Cancelled)),
		"total-dibatalkan " + strconv.FormatInt(file.CancelledTotal, 10),
		"uang-awal " + number(file.Opening),
		"uang-tutup " + number(file.Closing),
		"kunci " + file.Key,
	}
	for _, item := range items {
		lines = append(lines, "menu "+item.code+" "+strconv.FormatInt(item.quantity, 10)+" "+strconv.FormatInt(item.price, 10))
	}
	return strings.Join(lines, "\n")
}

// keyCode is how the POS shows a key: the first 8 bytes of its SHA-256 in
// groups of four, such as 1A2B-3C4D-5E6F-7A8B.
func keyCode(spki []byte) string {
	sum := sha256.Sum256(spki)
	digits := strings.ToUpper(hex.EncodeToString(sum[:8]))
	return digits[0:4] + "-" + digits[4:8] + "-" + digits[8:12] + "-" + digits[12:16]
}

// parseKey reads the public key that the POS exports.
func parseKey(spki []byte) (*ecdsa.PublicKey, error) {
	parsed, err := x509.ParsePKIXPublicKey(spki)
	if err != nil {
		return nil, errNotACashierKey
	}
	key, ok := parsed.(*ecdsa.PublicKey)
	if !ok || key.Curve != elliptic.P256() {
		return nil, errNotACashierKey
	}
	return key, nil
}

// verify reports whether a key signed the text.
func verify(key *ecdsa.PublicKey, text string, signature []byte) bool {
	if len(signature) != 64 {
		return false
	}
	r := new(big.Int).SetBytes(signature[:32])
	s := new(big.Int).SetBytes(signature[32:])
	hash := sha256.Sum256([]byte(text))
	return ecdsa.Verify(key, hash[:], r, s)
}

// decodeBase64 also takes base64 without the padding at the end.
func decodeBase64(text string) ([]byte, error) {
	return base64.RawStdEncoding.DecodeString(strings.TrimRight(strings.TrimSpace(text), "="))
}
