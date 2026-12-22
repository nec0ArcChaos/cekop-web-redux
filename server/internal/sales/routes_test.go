package sales_test

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/sales"
)

// cafe has Dika, the owner, Sari, who imports the files from the POS, and Fajar,
// who also takes care of the money. The menu has Latte in two variants and
// Tubruk in one, and the POS tablet is registered.
type cafe struct {
	apitest.App
	t      *testing.T
	dika   apitest.Device
	sari   apitest.Device
	fajar  apitest.Device
	tablet tablet
}

func open(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Penutup', '{sales}'), ('Keuangan', '{sales,finance}')")
	cafe := cafe{
		App:   app,
		t:     t,
		dika:  app.LoggedIn(apitest.Username, apitest.Password),
		sari:  app.AddEmployee("Sari", "Penutup"),
		fajar: app.AddEmployee("Fajar", "Keuangan"),
	}
	coffee := cafe.menu()[0].ID
	for _, product := range []products.ProductInput{
		{Name: "Latte", CategoryID: coffee, Variants: []products.VariantInput{{Name: "Panas", Price: 20000}, {Name: "Dingin", Price: 22000}}},
		{Name: "Tubruk", CategoryID: coffee, Variants: []products.VariantInput{{Price: 12000}}},
	} {
		apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/products", product), http.StatusNoContent, "")
	}
	cafe.tablet = newTablet(t)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/cashier-keys", cafe.tablet.input("Tablet kasir")), http.StatusNoContent, "")
	return cafe
}

func (c cafe) menu() []products.Category {
	c.t.Helper()
	return apitest.Read[[]products.Category](c.t, c.dika.Send(http.MethodGet, "/menu", nil))
}

// code finds a variant by what people call it, such as "Latte, Panas".
func (c cafe) code(name string) string {
	c.t.Helper()
	for _, category := range c.menu() {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				if strings.TrimSuffix(product.Name+", "+variant.Name, ", ") == name {
					return variant.Code
				}
			}
		}
	}
	c.t.Fatalf("%s is not on the menu", name)
	return ""
}

// tablet is a POS, with the key that never leaves it.
type tablet struct {
	t    *testing.T
	key  *ecdsa.PrivateKey
	spki []byte
	code string
}

func newTablet(t *testing.T) tablet {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	spki, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(spki)
	digits := strings.ToUpper(hex.EncodeToString(sum[:8]))
	code := digits[0:4] + "-" + digits[4:8] + "-" + digits[8:12] + "-" + digits[12:16]
	return tablet{t: t, key: key, spki: spki, code: code}
}

// input is what the back office reads from the key file.
func (p tablet) input(name string) sales.CashierKeyInput {
	return sales.CashierKeyInput{Name: name, Code: p.code, PublicKey: base64.StdEncoding.EncodeToString(p.spki)}
}

// sign does what the POS does when it exports a day.
func (p tablet) sign(file sales.SalesFile) sales.SalesFile {
	p.t.Helper()
	file.Key = p.code
	hash := sha256.Sum256([]byte(sales.SignedText(file)))
	r, s, err := ecdsa.Sign(rand.Reader, p.key, hash[:])
	if err != nil {
		p.t.Fatal(err)
	}
	signature := append(r.FillBytes(make([]byte, 32)), s.FillBytes(make([]byte, 32))...)
	file.Signature = base64.StdEncoding.EncodeToString(signature)
	return file
}

// sold is a quantity for each name on the menu, at the price it has now.
type sold map[string]int32

// file is the sales of a day as a file filled in by hand has them. Customers
// paid in cash.
func (c cafe) file(date string, sold sold) sales.SalesFile {
	c.t.Helper()
	prices := map[string]int64{}
	for _, category := range c.menu() {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				prices[variant.Code] = variant.Price
			}
		}
	}
	file := sales.SalesFile{Date: date, Items: []sales.FileItem{}}
	names := make([]string, 0, len(sold))
	for name := range sold {
		names = append(names, name)
	}
	slices.Sort(names)
	for _, name := range names {
		code := c.code(name)
		item := sales.FileItem{Code: code, Name: name, Price: prices[code], Quantity: sold[name]}
		file.Items = append(file.Items, item)
		file.Total += item.Price * int64(item.Quantity)
	}
	file.Orders = int32(len(file.Items))
	file.Cash = file.Total
	return file
}

// signed is a file that the POS exported.
func (c cafe) signed(date string, sold sold) sales.SalesFile {
	c.t.Helper()
	return c.tablet.sign(c.file(date, sold))
}

func (c cafe) tryImport(by apitest.Device, files ...sales.SalesFile) apitest.Response {
	c.t.Helper()
	return by.Send(http.MethodPost, "/sales/import", sales.SalesImport{Days: files})
}

// save imports files, and returns what they did.
func (c cafe) save(by apitest.Device, files ...sales.SalesFile) []sales.ImportedDay {
	c.t.Helper()
	return apitest.Read[[]sales.ImportedDay](c.t, c.tryImport(by, files...))
}

// day returns the date this many days from today.
func day(days int) string { return wib.Date(time.Now().AddDate(0, 0, days)) }

func path(date string) string { return "/sales/" + date }

func (c cafe) get(date string) sales.DaySales {
	c.t.Helper()
	answer := c.dika.Send(http.MethodGet, path(date), nil)
	if strings.Contains(answer.Body, "null") {
		c.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[sales.DaySales](c.t, answer)
}

func (c cafe) tryCancel(by apitest.Device, date string, version int32, reason string) apitest.Response {
	c.t.Helper()
	body := sales.SalesCancellation{Version: version, Reason: reason}
	return by.Send(http.MethodPut, path(date)+"/cancellation", body)
}

// describe writes down what was sold, such as "3 Latte, Panas @20000".
func describe(sale *sales.Sale) []string {
	if sale == nil {
		return nil
	}
	lines := []string{}
	for _, item := range sale.Items {
		lines = append(lines, fmt.Sprintf("%d %s @%d", item.Quantity, item.Name, item.Price))
	}
	return lines
}

func expectSold(t *testing.T, sale *sales.Sale, want ...string) {
	t.Helper()
	if got := describe(sale); !slices.Equal(got, want) {
		t.Errorf("sold %q, want %q", got, want)
	}
}

func TestImportFromThePOS(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	if got, want := cafe.get(day(0)), (sales.DaySales{Date: day(0), Cancelled: []sales.Sale{}}); !reflect.DeepEqual(got, want) {
		t.Errorf("before anything was imported: got %+v, want %+v", got, want)
	}

	file := cafe.file(day(0), sold{"Latte, Panas": 3, "Latte, Dingin": 5})
	// Latte, Panas also went for an older price, before it changed that day.
	file.Items = append(file.Items, sales.FileItem{Code: cafe.code("Latte, Panas"), Name: "Latte, Panas", Price: 18000, Quantity: 1})
	opening := int64(200000)
	file.Orders, file.Discount, file.Total, file.Cash, file.QRIS = 6, 8000, 180000, 100000, 80000
	file.Cancelled, file.CancelledTotal, file.Opening = 1, 22000, &opening
	imported := cafe.save(cafe.sari, cafe.tablet.sign(file))

	want := []sales.ImportedDay{{Date: day(0), Key: &sales.KeyName{Code: cafe.tablet.code, Name: "Tablet kasir"}, Quantity: 9, Total: 180000, Unknown: []string{}}}
	if !reflect.DeepEqual(imported, want) {
		t.Errorf("imported %+v, want %+v", imported, want)
	}
	got := cafe.get(day(0))
	expectSold(t, got.Sale, "5 Latte, Dingin @22000", "3 Latte, Panas @20000", "1 Latte, Panas @18000")
	sale := got.Sale
	if got.Version != 1 || sale.Key == nil || sale.Key.Name != "Tablet kasir" || sale.SavedBy != "Sari" {
		t.Errorf("got version %d, %+v", got.Version, sale)
	}
	if sale.Orders != 6 || sale.Quantity != 9 || sale.Total != 180000 || sale.Discount != 8000 || sale.Cash != 100000 || sale.QRIS != 80000 {
		t.Errorf("got %+v", sale)
	}
	if sale.CancelledOrders != 1 || sale.CancelledTotal != 22000 || sale.Opening == nil || *sale.Opening != opening || sale.Closing != nil {
		t.Errorf("got %+v", sale)
	}
	if sale.Items[0].VariantID == 0 || sale.Items[0].Code != cafe.code("Latte, Dingin") {
		t.Errorf("items %+v", sale.Items)
	}
	if age := time.Since(sale.SavedAt); age < -time.Minute || age > time.Minute {
		t.Errorf("saved at %v", sale.SavedAt)
	}
}

func TestNothingWasSold(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.save(cafe.sari, cafe.signed(day(0), sold{}))
	if got := cafe.get(day(0)); got.Version != 1 || got.Sale == nil || len(got.Sale.Items) != 0 || got.Sale.Total != 0 {
		t.Errorf("got %+v", got)
	}
}

// A file that someone changed after it left the POS is refused, as is a file
// signed by a tablet that nobody registered.
func TestOnlyFilesFromThePOSAreSigned(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	refused := func(file sales.SalesFile, field, message string) {
		t.Helper()
		want := fmt.Sprintf(`"name":"days[0].%s","message":"%s`, field, message)
		apitest.Expect(t, cafe.tryImport(cafe.sari, file), http.StatusUnprocessableEntity, want)
	}
	changed := cafe.signed(day(0), sold{"Tubruk": 2})
	changed.Items[0].Quantity, changed.Total, changed.Cash = 1, 12000, 12000
	refused(changed, "signature", "Tanda tangannya tidak cocok")

	// Names are only for people to read.
	renamed := cafe.signed(day(0), sold{"Tubruk": 2})
	renamed.Items[0].Name = "Kopi tubruk"
	cafe.save(cafe.sari, renamed)
	expectSold(t, cafe.get(day(0)).Sale, "2 Kopi tubruk @12000")

	broken := cafe.signed(day(0), sold{"Tubruk": 2})
	broken.Signature = "bukan tanda tangan"
	refused(broken, "signature", "Tanda tangannya tidak cocok")

	other := newTablet(t)
	refused(other.sign(cafe.file(day(0), sold{"Tubruk": 1})), "key", "Kunci kasir "+other.code+" belum didaftarkan.")
	// Someone who pretends to be the tablet does not have its key.
	pretend := other.sign(cafe.file(day(0), sold{"Tubruk": 1}))
	pretend.Key = cafe.tablet.code
	refused(pretend, "signature", "Tanda tangannya tidak cocok")

	withoutSignature := cafe.signed(day(0), sold{"Tubruk": 1})
	withoutSignature.Signature = ""
	refused(withoutSignature, "signature", "Isi Kode kunci dan Tanda tangan dua-duanya")
	expectSold(t, cafe.get(day(0)).Sale, "2 Kopi tubruk @12000")
}

// The POS can have sold something that the menu does not have any more, or
// never had. It keeps the name in the file.
func TestCodesTheMenuDoesNotKnow(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	file := cafe.file(day(0), sold{"Tubruk": 1})
	file.Items = append(file.Items, sales.FileItem{Code: "M-9999", Name: "Kopi susu gula aren", Price: 18000, Quantity: 2})
	file.Total, file.Cash = 48000, 48000
	imported := cafe.save(cafe.sari, cafe.tablet.sign(file))
	if !slices.Equal(imported[0].Unknown, []string{"M-9999"}) {
		t.Errorf("unknown %q", imported[0].Unknown)
	}
	got := cafe.get(day(0)).Sale
	expectSold(t, got, "2 Kopi susu gula aren @18000", "1 Tubruk @12000")
	if got.Items[0].VariantID != 0 || got.Items[0].Code != "M-9999" || got.Total != 48000 {
		t.Errorf("got %+v", got)
	}

	cafe.Exec("UPDATE products SET active = false WHERE name = 'Tubruk'")
	cafe.save(cafe.sari, cafe.tablet.sign(cafe.file(day(-1), sold{"Tubruk": 3})))
	expectSold(t, cafe.get(day(-1)).Sale, "3 Tubruk @12000")
}

func TestFilesFilledInByHand(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	file := cafe.file(day(0), sold{"Latte, Panas": 2})
	file.Items[0].Name = ""
	file.Orders, file.Cash = 0, 0

	apitest.Expect(t, cafe.tryImport(cafe.sari, file), http.StatusForbidden, "akses Keuangan")
	cafe.save(cafe.fajar, file)
	got := cafe.get(day(0))
	expectSold(t, got.Sale, "2 Latte, Panas @20000")
	if got.Sale.Key != nil || got.Sale.SavedBy != "Fajar" || got.Sale.Cash != 0 || got.Sale.Total != 40000 {
		t.Errorf("got %+v", got.Sale)
	}

	unknown := cafe.file(day(-1), sold{"Tubruk": 1})
	unknown.Items[0].Code = "M-9999"
	apitest.Expect(t, cafe.tryImport(cafe.fajar, unknown), http.StatusUnprocessableEntity, `"name":"days[0].items[0].code","message":"Kode ini tidak ada di menu."`)

	totals := apitest.Read[[]sales.DayTotal](t, cafe.dika.Send(http.MethodGet, fmt.Sprintf("/sales?from=%[1]s&to=%[1]s", day(0)), nil))
	if want := []sales.DayTotal{{Date: day(0), Recorded: true, Manual: true, Quantity: 2, Total: 40000}}; !slices.Equal(totals, want) {
		t.Errorf("got %+v, want %+v", totals, want)
	}
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for name, tt := range map[string]struct {
		change func(*sales.SalesFile)
		field  string
		want   string
	}{
		"total without the discount": {func(f *sales.SalesFile) { f.Discount = 1000 }, "total", "Harus sama dengan jumlah semua menu dikurangi diskon, yaitu 23000."},
		"more paid than the total":   {func(f *sales.SalesFile) { f.QRIS = 1 }, "cash", "Tunai dan QRIS bersama-sama tidak boleh lebih dari Total."},
		"a space in a code":          {func(f *sales.SalesFile) { f.Items[0].Code = "M 0001" }, "items[0].code", "Kode menu hanya boleh"},
		"no price":                   {func(f *sales.SalesFile) { f.Items[0].Price = 0 }, "items[0].price", "Minimal 1."},
		"nothing sold":               {func(f *sales.SalesFile) { f.Items[0].Quantity = 0 }, "items[0].quantity", "Minimal 1."},
		"tomorrow":                   {func(f *sales.SalesFile) { f.Date = day(1) }, "date", "Tanggal ini belum tiba."},
	} {
		t.Run(name, func(t *testing.T) {
			file := cafe.file(day(0), sold{"Tubruk": 2})
			tt.change(&file)
			want := fmt.Sprintf(`"name":"days[0].%s","message":"%s`, tt.field, tt.want)
			apitest.Expect(t, cafe.tryImport(cafe.fajar, file), http.StatusUnprocessableEntity, want)
		})
	}

	twice := cafe.signed(day(0), sold{"Tubruk": 2})
	apitest.Expect(t, cafe.tryImport(cafe.sari, twice, twice), http.StatusUnprocessableEntity, `"name":"days[1].date","message":"Tanggal ini sudah ada di file lain."`)

	// All files or none.
	wrong := cafe.signed(day(-1), sold{"Tubruk": 1})
	wrong.Total++
	apitest.Expect(t, cafe.tryImport(cafe.sari, cafe.signed(day(0), sold{"Tubruk": 1}), wrong), http.StatusUnprocessableEntity, `"name":"days[1].total"`)
	if got := cafe.get(day(0)); got.Sale != nil || got.Version != 0 {
		t.Errorf("a refused file was saved: %+v", got)
	}
}

func TestOldDaysNeedAPermission(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for _, date := range []string{day(0), day(-1)} {
		cafe.save(cafe.sari, cafe.signed(date, sold{"Tubruk": 1}))
		apitest.Expect(t, cafe.sari.Send(http.MethodGet, path(date), nil), http.StatusOK, "Tubruk")
	}
	for _, date := range []string{day(-2), day(-400)} {
		apitest.Expect(t, cafe.tryImport(cafe.sari, cafe.signed(date, sold{"Tubruk": 1})), http.StatusUnprocessableEntity, "hari ini dan kemarin")
		apitest.Expect(t, cafe.sari.Send(http.MethodGet, path(date), nil), http.StatusForbidden, "hari ini dan kemarin")
		cafe.save(cafe.dika, cafe.signed(date, sold{"Tubruk": 2}))
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodGet, path(day(1)), nil), http.StatusUnprocessableEntity, "belum tiba")
	apitest.Expect(t, cafe.dika.Send(http.MethodGet, path("2026-02-30"), nil), http.StatusUnprocessableEntity, "")
}

// Importing a day again replaces what is there, which stays for the record.
func TestImportADayAgain(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	first := cafe.signed(day(0), sold{"Tubruk": 2})
	cafe.save(cafe.sari, first)
	before := cafe.get(day(0))

	again := cafe.save(cafe.sari, first)
	if !again[0].Unchanged || again[0].Replaces != nil {
		t.Errorf("the same file again: %+v", again[0])
	}
	if got := cafe.get(day(0)); !reflect.DeepEqual(got, before) {
		t.Errorf("the same file changed the day: %+v", got)
	}

	later := cafe.signed(day(0), sold{"Tubruk": 3, "Latte, Panas": 1})
	preview := apitest.Read[[]sales.ImportedDay](t, cafe.dika.Send(http.MethodPost, "/sales/import", sales.SalesImport{Days: []sales.SalesFile{later}, DryRun: true}))
	if replaces := preview[0].Replaces; replaces == nil || replaces.Manual || replaces.Total != 24000 || replaces.SavedBy != "Sari" || preview[0].Total != 56000 {
		t.Errorf("preview %+v, replaces %+v", preview[0], replaces)
	}
	if got := cafe.get(day(0)); !reflect.DeepEqual(got, before) {
		t.Errorf("a preview saved something: %+v", got)
	}

	cafe.save(cafe.dika, later)
	got := cafe.get(day(0))
	expectSold(t, got.Sale, "3 Tubruk @12000", "1 Latte, Panas @20000")
	if got.Version != 3 || got.Sale.SavedBy != "Dika" || len(got.Cancelled) != 1 {
		t.Fatalf("got %+v", got)
	}
	replaced := got.Cancelled[0]
	if why := replaced.Cancellation; why == nil || why.By != "Dika" || why.Reason != "Diganti dengan file yang diimpor sesudahnya." {
		t.Errorf("cancellation %+v", why)
	}
	replaced.Cancellation = nil
	if !reflect.DeepEqual(replaced, *before.Sale) {
		t.Errorf("got %+v, want %+v", replaced, *before.Sale)
	}
}

// Three people import the same file at once. It is saved once.
func TestTheSameFileAtOnce(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	file := cafe.signed(day(0), sold{"Tubruk": 2})
	unchanged := 0
	for _, answer := range cafe.AtOnce("sales", func() apitest.Response { return cafe.tryImport(cafe.sari, file) }) {
		days := apitest.Read[[]sales.ImportedDay](t, answer)
		if days[0].Unchanged {
			unchanged++
		}
	}
	if got := cafe.get(day(0)); unchanged != 2 || got.Version != 1 || len(got.Cancelled) != 0 {
		t.Errorf("%d were unchanged, got %+v", unchanged, got)
	}
}

func TestDayTotals(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	file := cafe.file(day(-1), sold{"Latte, Panas": 3, "Latte, Dingin": 5})
	file.Discount, file.Total, file.Cash, file.QRIS = 10000, 160000, 60000, 100000
	cafe.save(cafe.dika, cafe.tablet.sign(file), cafe.signed(day(-3), sold{"Tubruk": 2}))
	cafe.Exec("INSERT INTO closings (first_day, last_day, reason) VALUES ($1::date, $2::date, ''), ($2::date, $2::date, '')", day(-3), day(-2))

	list := func(by apitest.Device, from, to string) apitest.Response {
		return by.Send(http.MethodGet, fmt.Sprintf("/sales?from=%s&to=%s", from, to), nil)
	}
	got := apitest.Read[[]sales.DayTotal](t, list(cafe.dika, day(-4), day(0)))
	want := []sales.DayTotal{
		{Date: day(-4)},
		{Date: day(-3), Recorded: true, Closed: true, Quantity: 2, Total: 24000, Cash: 24000},
		{Date: day(-2), Closed: true},
		{Date: day(-1), Recorded: true, Quantity: 8, Total: 160000, Discount: 10000, Cash: 60000, QRIS: 100000},
		{Date: day(0)},
	}
	if !slices.Equal(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}

	if got := apitest.Read[[]sales.DayTotal](t, list(cafe.dika, "2026-03-01", "2026-05-01")); len(got) != 62 {
		t.Errorf("two months have %d days", len(got))
	}
	apitest.Expect(t, list(cafe.dika, "2026-03-01", "2026-05-02"), http.StatusUnprocessableEntity, "paling banyak dua bulan")
	if got := apitest.Read[[]sales.DayTotal](t, list(cafe.sari, day(-1), day(0))); len(got) != 2 {
		t.Errorf("Sari gets %+v", got)
	}
	apitest.Expect(t, list(cafe.sari, day(-2), day(0)), http.StatusForbidden, "hari ini dan kemarin")
}

func TestCancelADay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.save(cafe.sari, cafe.signed(day(0), sold{"Tubruk": 2}))
	before := cafe.get(day(0))

	apitest.Expect(t, cafe.tryCancel(cafe.sari, day(0), 1, "Salah tanggal"), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "  "), http.StatusUnprocessableEntity, `"name":"reason","message":"Wajib diisi."`)
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(-1), 0, "Salah tanggal"), http.StatusNotFound, "Belum ada penjualan")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 0, "Salah tanggal"), http.StatusConflict, "baru saja diubah orang lain")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, " Salah tanggal "), http.StatusNoContent, "")

	got := cafe.get(day(0))
	if got.Sale != nil || got.Version != 2 || len(got.Cancelled) != 1 {
		t.Fatalf("got %+v", got)
	}
	cancelled := got.Cancelled[0]
	if why := cancelled.Cancellation; why == nil || why.By != "Dika" || why.Reason != "Salah tanggal" || time.Since(why.At) > time.Minute {
		t.Errorf("cancellation = %+v", why)
	}
	cancelled.Cancellation = nil
	if !reflect.DeepEqual(cancelled, *before.Sale) {
		t.Errorf("got %+v, want %+v", cancelled, *before.Sale)
	}
	today := fmt.Sprintf("/sales?from=%[1]s&to=%[1]s", day(0))
	apitest.Expect(t, cafe.dika.Send(http.MethodGet, today, nil), http.StatusOK, `"recorded":false,"closed":false,"manual":false,"quantity":0,"total":0`)
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 2, "Sekali lagi"), http.StatusNotFound, "Belum ada penjualan")

	// The day can be imported again, and cancelled again.
	cafe.save(cafe.sari, cafe.signed(day(0), sold{"Latte, Panas": 1}))
	again := cafe.get(day(0))
	expectSold(t, again.Sale, "1 Latte, Panas @20000")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), again.Version, "Masih salah"), http.StatusNoContent, "")
	if got := cafe.get(day(0)); got.Sale != nil || len(got.Cancelled) != 2 {
		t.Errorf("got %+v", got)
	}
}

func TestSalesChangesAreLogged(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	first := cafe.save(cafe.sari, cafe.signed(day(0), sold{"Latte, Panas": 3, "Latte, Dingin": 5}))
	firstID := cafe.get(day(0)).Sale.ID
	cafe.save(cafe.fajar, cafe.file(day(0), sold{"Latte, Panas": 4}))
	secondID := cafe.get(day(0)).Sale.ID
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 3, "Salah tanggal"), http.StatusNoContent, "")

	date := day(0)
	if got, want := cafe.ChangeLog("sales", firstID), []string{
		`sari sales.imported {"key": "` + first[0].Key.Code + `", "date": "` + date + `", "total": 170000, "manual": false, "quantity": 8}`,
	}; !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	if got, want := cafe.ChangeLog("sales", secondID), []string{
		fmt.Sprintf(`fajar sales.imported {"date": "%s", "total": 80000, "manual": true, "quantity": 4, "replaced": %d}`, date, firstID),
		`dika sales.cancelled {"date": "` + date + `", "total": 80000, "reason": "Salah tanggal", "quantity": 4}`,
	}; !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestCashierKeys(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	second := newTablet(t)
	for _, device := range []apitest.Device{cafe.sari, cafe.fajar} {
		apitest.Expect(t, device.Send(http.MethodGet, "/cashier-keys", nil), http.StatusForbidden, "")
		apitest.Expect(t, device.Send(http.MethodPost, "/cashier-keys", second.input("Tablet baru")), http.StatusForbidden, "")
	}

	add := func(input sales.CashierKeyInput) apitest.Response {
		return cafe.dika.Send(http.MethodPost, "/cashier-keys", input)
	}
	notAKey := second.input("Tablet baru")
	notAKey.PublicKey = base64.StdEncoding.EncodeToString([]byte("bukan kunci"))
	apitest.Expect(t, add(notAKey), http.StatusUnprocessableEntity, `"name":"publicKey","message":"Ini bukan kunci kasir dari POS.`)
	wrongCode := second.input("Tablet baru")
	wrongCode.Code = cafe.tablet.code
	apitest.Expect(t, add(wrongCode), http.StatusUnprocessableEntity, `"name":"code"`)
	apitest.Expect(t, add(second.input(" ")), http.StatusUnprocessableEntity, `"name":"name","message":"Wajib diisi."`)
	apitest.Expect(t, add(cafe.tablet.input("Lagi")), http.StatusConflict, "sudah terdaftar")
	apitest.Expect(t, add(second.input(" Tablet baru ")), http.StatusNoContent, "")

	keys := apitest.Read[[]sales.CashierKey](t, cafe.dika.Send(http.MethodGet, "/cashier-keys", nil))
	if len(keys) != 2 || keys[1].Code != second.code || keys[1].Name != "Tablet baru" || keys[1].AddedBy != "Dika" {
		t.Fatalf("keys %+v", keys)
	}

	// What was imported with a key that is removed stays, but no new files.
	cafe.save(cafe.sari, cafe.signed(day(0), sold{"Tubruk": 1}))
	remove := func(id int64) apitest.Response {
		return cafe.dika.Send(http.MethodDelete, fmt.Sprintf("/cashier-keys/%d", id), nil)
	}
	apitest.Expect(t, cafe.sari.Send(http.MethodDelete, fmt.Sprintf("/cashier-keys/%d", keys[0].ID), nil), http.StatusForbidden, "")
	apitest.Expect(t, remove(keys[0].ID), http.StatusNoContent, "")
	apitest.Expect(t, remove(keys[0].ID), http.StatusNotFound, "sudah dihapus")
	apitest.Expect(t, cafe.tryImport(cafe.sari, cafe.signed(day(0), sold{"Tubruk": 2})), http.StatusUnprocessableEntity, "belum didaftarkan")
	if got := cafe.get(day(0)).Sale; got.Key == nil || got.Key.Name != "Tablet kasir" {
		t.Errorf("got %+v", got)
	}

	// It can be registered again, for example if it was removed by mistake.
	apitest.Expect(t, add(cafe.tablet.input("Tablet kasir")), http.StatusNoContent, "")
	cafe.save(cafe.sari, cafe.signed(day(0), sold{"Tubruk": 2}))

	want := []string{`dika cashier_key.removed {"code": "` + cafe.tablet.code + `", "name": "Tablet kasir"}`}
	if got := cafe.ChangeLog("cashier_key", keys[0].ID); !slices.Equal(got[1:], want) {
		t.Errorf("log %q, want %q", got, want)
	}
}

func TestStartingRoles(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	admin := cafe.AddEmployee("Rina", "Admin")
	apitest.Expect(t, admin.Send(http.MethodGet, path(day(-2)), nil), http.StatusOK, "")
}

func TestReport(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	report := func(by apitest.Device, from, to string) apitest.Response {
		return by.Send(http.MethodGet, fmt.Sprintf("/sales/report?from=%s&to=%s", from, to), nil)
	}
	empty := apitest.Read[sales.Report](t, report(cafe.dika, day(-1), day(0)))
	if empty.FirstDay != "" || len(empty.Days) != 2 || len(empty.Items) != 0 {
		t.Errorf("before anything was sold: %+v", empty)
	}

	discounted := cafe.file(day(-2), sold{"Latte, Panas": 3, "Tubruk": 1})
	discounted.Discount, discounted.Total, discounted.Cash = 2000, 70000, 70000
	cafe.save(cafe.dika,
		cafe.signed(day(-5), sold{"Tubruk": 9}),
		cafe.tablet.sign(discounted),
		cafe.signed(day(-1), sold{"Latte, Panas": 2, "Latte, Dingin": 5}),
	)
	// Only what counts, at the price of that day.
	cafe.Exec("UPDATE product_variants SET price = price * 2")
	cafe.save(cafe.dika, cafe.signed(day(0), sold{"Latte, Dingin": 1}))
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "Salah tanggal"), http.StatusNoContent, "")

	got := apitest.Read[sales.Report](t, report(cafe.dika, day(-2), day(0)))
	if got.FirstDay != day(-5) {
		t.Errorf("first day %s, want %s", got.FirstDay, day(-5))
	}
	if len(got.Days) != 3 || got.Days[0].Total != 70000 || got.Days[0].Discount != 2000 || got.Days[1].Total != 150000 || got.Days[2].Recorded {
		t.Errorf("days %+v", got.Days)
	}
	want := []sales.ItemTotal{
		// With as many sold, what brought in more comes first. Totals are before
		// discounts.
		{Code: cafe.code("Latte, Dingin"), Category: "Kopi", Name: "Latte, Dingin", Quantity: 5, Total: 110000},
		{Code: cafe.code("Latte, Panas"), Category: "Kopi", Name: "Latte, Panas", Quantity: 5, Total: 100000},
		{Code: cafe.code("Tubruk"), Category: "Kopi", Name: "Tubruk", Quantity: 1, Total: 12000},
	}
	for i := range got.Items {
		got.Items[i].VariantID = 0
	}
	if !slices.Equal(got.Items, want) {
		t.Errorf("items\n got %+v\nwant %+v", got.Items, want)
	}

	// 2024 has a leap day.
	if year := apitest.Read[sales.Report](t, report(cafe.dika, "2024-01-01", "2024-12-31")); len(year.Days) != 366 {
		t.Errorf("a year has %d days", len(year.Days))
	}
	apitest.Expect(t, report(cafe.dika, "2024-01-01", "2025-01-01"), http.StatusUnprocessableEntity, "paling lama setahun")
	apitest.Expect(t, report(cafe.dika, day(0), day(1)), http.StatusUnprocessableEntity, "belum tiba")
	apitest.Expect(t, report(cafe.sari, day(0), day(0)), http.StatusForbidden, "tidak punya akses")
}

// Each item is in the report once, at the prices it had on the days it was sold,
// with the name it has on the menu now. What was cancelled does not count.
func TestReportItems(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.save(cafe.dika, cafe.signed(day(-2), sold{"Latte, Panas": 2, "Tubruk": 1}))
	cafe.Exec("UPDATE product_variants SET price = 25000 WHERE price = 20000")
	unknown := cafe.file(day(-1), sold{"Latte, Panas": 1, "Tubruk": 3})
	unknown.Items = append(unknown.Items, sales.FileItem{Code: "M-9999", Name: "Es kopi", Price: 15000, Quantity: 1})
	unknown.Total, unknown.Cash = 76000, 76000
	cafe.save(cafe.dika, cafe.tablet.sign(unknown))
	cafe.save(cafe.dika, cafe.signed(day(0), sold{"Latte, Dingin": 7}))
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "Salah tanggal"), http.StatusNoContent, "")
	cafe.Exec("UPDATE products SET name = 'Kopi tubruk' WHERE name = 'Tubruk'")

	report := apitest.Read[sales.Report](t, cafe.dika.Send(http.MethodGet, fmt.Sprintf("/sales/report?from=%s&to=%s", day(-2), day(0)), nil))
	var items []string
	for _, item := range report.Items {
		items = append(items, fmt.Sprintf("%d %s (%s) = %d", item.Quantity, item.Name, item.Category, item.Total))
	}
	if want := []string{"4 Kopi tubruk (Kopi) = 48000", "3 Latte, Panas (Kopi) = 65000", "1 Es kopi () = 15000"}; !slices.Equal(items, want) {
		t.Errorf("items %q, want %q", items, want)
	}
	if report.FirstDay != day(-2) || report.Days[1].Total != 76000 || report.Days[2].Recorded {
		t.Errorf("report %+v", report)
	}
}
