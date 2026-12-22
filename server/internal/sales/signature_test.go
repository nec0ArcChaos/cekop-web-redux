package sales

import (
	"strings"
	"testing"
)

// The POS signs with WebCrypto. This key and signature were made that way, from
// the same sales as the test of signedText in packages/excel/src/sales.test.ts.
const (
	posKey       = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAERNKnZS0/XskGdQGEnFvRMN3tJ8aGyTsBgTzEllVBFmAUAkNwxhPl+Po/wwTga3khiyGq9c18XzvyDRtaL+xPaA=="
	posKeyCode   = "910C-75D1-2EC7-8E8D"
	posSignature = "wOefNw4ATjKgINHBbF0PulBmhzmvfbufNjcaQJXDBRECvsBlUGN48F54KksEMtMylpOThv8O9MdD5+Gnh6aXSQ=="
)

func posSales() SalesFile {
	opening := int64(100000)
	return SalesFile{
		Date: "2026-12-21", Orders: 3, Total: 64500, Discount: 5000, Cash: 40000, QRIS: 24500,
		Cancelled: 1, CancelledTotal: 12500, Opening: &opening, Key: posKeyCode,
		Items: []FileItem{
			{Code: "M-0021", Price: 12500, Quantity: 2},
			{Code: "M-0011", Price: 22000, Quantity: 1},
			{Code: "M-0011", Price: 20000, Quantity: 1},
		},
	}
}

func TestSignedTextIsTheSameAsInThePOS(t *testing.T) {
	file := posSales()
	file.Key = "1A2B-3C4D-5E6F-7A8B"
	want := strings.Join([]string{
		"cerita-kopi penjualan 1",
		"tanggal 2026-12-21",
		"pesanan 3",
		"total 64500",
		"diskon 5000",
		"tunai 40000",
		"qris 24500",
		"dibatalkan 1",
		"total-dibatalkan 12500",
		"uang-awal 100000",
		"uang-tutup -",
		"kunci 1A2B-3C4D-5E6F-7A8B",
		"menu M-0011 1 20000",
		"menu M-0011 1 22000",
		"menu M-0021 2 12500",
	}, "\n")
	if got := SignedText(file); got != want {
		t.Errorf("got\n%s\nwant\n%s", got, want)
	}

	// The same item at the same price twice counts as one line.
	file.Items = append(file.Items, FileItem{Code: "M-0021", Price: 12500, Quantity: 3})
	if got := SignedText(file); !strings.HasSuffix(got, "\nmenu M-0021 5 12500") {
		t.Errorf("got\n%s", got)
	}
}

func TestSignatureFromThePOS(t *testing.T) {
	spki, err := decodeBase64(posKey)
	if err != nil {
		t.Fatal(err)
	}
	if got := keyCode(spki); got != posKeyCode {
		t.Errorf("code %s, want %s", got, posKeyCode)
	}
	key, err := parseKey(spki)
	if err != nil {
		t.Fatal(err)
	}
	signature, err := decodeBase64(posSignature)
	if err != nil {
		t.Fatal(err)
	}
	if !verify(key, SignedText(posSales()), signature) {
		t.Error("the signature of the POS does not match")
	}

	changed := posSales()
	changed.Items[0].Quantity = 1
	changed.Total, changed.Cash = 52000, 27500
	if verify(key, SignedText(changed), signature) {
		t.Error("the signature matches sales that someone changed")
	}
	if verify(key, SignedText(posSales()), signature[:63]) {
		t.Error("a signature that is too short matches")
	}
}

func TestOnlyECDSAKeysOnP256(t *testing.T) {
	for name, spki := range map[string]string{
		"not base64":  "!!!",
		"not a key":   "bm90IGEga2V5",
		"Ed25519 key": "MCowBQYDK2VwAyEAE2uTwdtUfAyhPVnx+dd8dHwUQhx76qvFVLGF3BovfiU=",
		"P-384 key":   "MHYwEAYHKoZIzj0CAQYFK4EEACIDYgAE/VVZmJIxl4OThPPUVM4SL26tNBpCKwxpTl2U1ZQnwEBSZL3srgwwtXfiEoPrvuSCvhPMj6Jskq69ERbQv6ZLM1nLNPr4Pka3umzMGW0EDnjIMWjgYg7XBFNhTaTQczJW",
	} {
		bytes, err := decodeBase64(spki)
		if err != nil {
			continue
		}
		if _, err := parseKey(bytes); err == nil {
			t.Errorf("%s: read as a cashier key", name)
		}
	}
}
