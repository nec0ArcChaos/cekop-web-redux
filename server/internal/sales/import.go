package sales

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/stock"
)

// The back office reads the sales files and sends what is in them here. A file
// from the POS is signed, so its numbers are exactly what the POS counted. A file
// without a signature was filled in by hand, which needs the Keuangan permission.

// replacedReason is what a day that is imported again says about the file before.
const replacedReason = "Diganti dengan file yang diimpor sesudahnya."

var (
	errManual   = apierror.New(http.StatusForbidden, "Penjualan yang diisi manual hanya bisa diimpor oleh yang punya akses Keuangan.")
	codePattern = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)
)

// SalesFile is the sales of one day, as the file has them.
type SalesFile struct {
	Date           string     `json:"date" format:"date"`
	Orders         int32      `json:"orders" minimum:"0" maximum:"100000" doc:"Paid orders, without the cancelled ones"`
	Total          int64      `json:"total" minimum:"0" maximum:"10000000000" doc:"What customers paid, in rupiah, after discounts"`
	Discount       int64      `json:"discount" minimum:"0" maximum:"10000000000"`
	Cash           int64      `json:"cash" minimum:"0" maximum:"10000000000" doc:"0 if a file filled in by hand does not say"`
	QRIS           int64      `json:"qris" minimum:"0" maximum:"10000000000" doc:"0 if a file filled in by hand does not say"`
	Cancelled      int32      `json:"cancelled" minimum:"0" maximum:"100000" doc:"How many orders were cancelled"`
	CancelledTotal int64      `json:"cancelledTotal" minimum:"0" maximum:"10000000000"`
	Opening        *int64     `json:"opening,omitempty" minimum:"0" maximum:"10000000000" doc:"Cash in the drawer before the first sale, if it was counted"`
	Closing        *int64     `json:"closing,omitempty" minimum:"0" maximum:"10000000000" doc:"Cash in the drawer when the café closed, if it was counted"`
	Key            string     `json:"key,omitempty" maxLength:"19" doc:"The code of the cashier key. Leave it out, and the signature too, for a file filled in by hand"`
	Signature      string     `json:"signature,omitempty" maxLength:"200" doc:"In base64"`
	Items          []FileItem `json:"items" maxItems:"2000"`
}

type FileItem struct {
	Code     string `json:"code" maxLength:"20" doc:"Such as M-0012"`
	Name     string `json:"name,omitempty" maxLength:"150" doc:"Only for people to read. Left out, it is the name on the menu"`
	Price    int64  `json:"price" minimum:"1" maximum:"10000000" doc:"Of one, in rupiah, before discounts"`
	Quantity int32  `json:"quantity" minimum:"1" maximum:"100000"`
}

type SalesImport struct {
	Days   []SalesFile `json:"days" minItems:"1" maxItems:"31" doc:"One for each file"`
	DryRun bool        `json:"dryRun,omitempty" doc:"Only check the files and say what would change, and save nothing"`
}

// ImportedDay says what a file does, in the order of the files.
type ImportedDay struct {
	Date     string   `json:"date" format:"date"`
	Key      *KeyName `json:"key,omitempty" doc:"Missing if the file was filled in by hand"`
	Quantity int64    `json:"quantity"`
	Total    int64    `json:"total"`
	Unknown  []string `json:"unknown" doc:"Codes that the menu does not have. Those items keep the name in the file"`
	// Nothing changes when the same file is imported again.
	Unchanged bool      `json:"unchanged" doc:"Whether that day has exactly this already"`
	Replaces  *Replaced `json:"replaces,omitempty" doc:"What is there now, which this file replaces"`
}

type Replaced struct {
	Manual  bool      `json:"manual"`
	Total   int64     `json:"total"`
	SavedBy string    `json:"savedBy"`
	SavedAt time.Time `json:"savedAt"`
}

// importSales saves the files, all of them or none.
func (s *Service) importSales(ctx context.Context, by auth.User, input SalesImport) ([]ImportedDay, error) {
	var dates []string
	for i, file := range input.Days {
		if slices.Contains(dates, file.Date) {
			return nil, invalidFile(i, "date", "Tanggal ini sudah ada di file lain.")
		}
		dates = append(dates, file.Date)
		if err := checkFile(by, i, file); err != nil {
			return nil, err
		}
	}
	// Always in the same order, so that two imports never wait for each other.
	slices.Sort(dates)

	var days []ImportedDay
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		for _, date := range dates {
			if err := queries.LockSalesDay(ctx, date); err != nil {
				return err
			}
		}
		days = make([]ImportedDay, len(input.Days))
		for i, file := range input.Days {
			var err error
			if days[i], err = importDay(ctx, queries, by, i, file); err != nil {
				return err
			}
		}
		if input.DryRun {
			return errDryRun
		}
		return nil
	})
	if errors.Is(err, errDryRun) {
		err = nil
	}
	return days, err
}

var errDryRun = errors.New("dry run")

func invalidFile(i int, field, message string) error {
	return apierror.Invalid(fmt.Sprintf("days[%d].%s", i, field), message)
}

// checkFile checks what a file can say without looking in the database.
func checkFile(by auth.User, i int, file SalesFile) error {
	if err := checkDay(by, file.Date); err != nil {
		if problem, ok := errors.AsType[*apierror.Error](err); ok {
			return invalidFile(i, "date", problem.Detail)
		}
		return err
	}
	if (file.Key == "") != (file.Signature == "") {
		return invalidFile(i, "signature", "Isi Kode kunci dan Tanda tangan dua-duanya, atau kosongkan dua-duanya untuk penjualan yang diisi manual.")
	}
	if file.Key == "" && !by.May(auth.ManageFinance) {
		return errManual
	}

	var subtotal int64
	for at, item := range file.Items {
		if !codePattern.MatchString(item.Code) {
			return invalidFile(i, fmt.Sprintf("items[%d].code", at), "Kode menu hanya boleh berisi huruf, angka, dan tanda minus, seperti M-0012.")
		}
		subtotal += int64(item.Quantity) * item.Price
	}
	if want := subtotal - file.Discount; file.Total != want {
		return invalidFile(i, "total", fmt.Sprintf("Harus sama dengan jumlah semua menu dikurangi diskon, yaitu %d.", want))
	}
	if file.Cash+file.QRIS > file.Total {
		return invalidFile(i, "cash", "Tunai dan QRIS bersama-sama tidak boleh lebih dari Total.")
	}
	return nil
}

// importDay saves one file, unless the day has exactly that already. What was
// there stays for the record, as cancelled.
func importDay(ctx context.Context, queries *dbgen.Queries, by auth.User, i int, file SalesFile) (ImportedDay, error) {
	var keyID *int64
	var signature []byte
	found := ImportedDay{Date: file.Date, Total: file.Total, Unknown: []string{}}
	if file.Key != "" {
		key, err := checkSignature(ctx, queries, i, file)
		if err != nil {
			return ImportedDay{}, err
		}
		keyID, signature = &key.ID, key.signature
		found.Key = &KeyName{Code: file.Key, Name: key.Name}
	}

	items, err := itemsOf(ctx, queries, i, file)
	if err != nil {
		return ImportedDay{}, err
	}
	for _, item := range items {
		found.Quantity += int64(item.Quantity)
		if item.VariantID == nil {
			found.Unknown = append(found.Unknown, item.Code)
		}
	}

	before, err := getDay(ctx, queries, file.Date)
	if err != nil {
		return ImportedDay{}, err
	}
	if before.Sale != nil {
		if found.Unchanged = isSame(*before.Sale, file, found.Key, items); found.Unchanged {
			return found, nil
		}
		found.Replaces = &Replaced{
			Manual:  before.Sale.Key == nil,
			Total:   before.Sale.Total,
			SavedBy: before.Sale.SavedBy,
			SavedAt: before.Sale.SavedAt,
		}
		err := queries.CancelSale(ctx, dbgen.CancelSaleParams{ID: before.Sale.ID, CancelledBy: by.ID, Reason: replacedReason})
		if err != nil {
			return ImportedDay{}, err
		}
		before.Version++
	}

	day, err := wib.At(file.Date, "00:00")
	if err != nil {
		return ImportedDay{}, err
	}
	id, err := queries.AddSale(ctx, dbgen.AddSaleParams{
		Day:             day,
		SavedBy:         by.ID,
		Version:         before.Version + 1,
		CashierKeyID:    keyID,
		Signature:       signature,
		Orders:          file.Orders,
		Discount:        file.Discount,
		Cash:            file.Cash,
		Qris:            file.QRIS,
		CancelledOrders: file.Cancelled,
		CancelledTotal:  file.CancelledTotal,
		OpeningCash:     file.Opening,
		ClosingCash:     file.Closing,
	})
	if err != nil {
		return ImportedDay{}, err
	}
	rows := make([]dbgen.AddSaleItemsParams, len(items))
	for at, item := range items {
		rows[at] = dbgen.AddSaleItemsParams{SaleID: id, VariantID: item.VariantID, Code: item.Code, Name: item.Name, Quantity: item.Quantity, Price: item.Price}
	}
	if _, err := queries.AddSaleItems(ctx, rows); err != nil {
		return ImportedDay{}, err
	}
	if err := stock.UseForSale(ctx, queries, id); err != nil {
		return ImportedDay{}, err
	}

	details := map[string]any{"date": file.Date, "quantity": found.Quantity, "total": file.Total, "manual": found.Key == nil}
	if found.Key != nil {
		details["key"] = found.Key.Code
	}
	if before.Sale != nil {
		details["replaced"] = before.Sale.ID
	}
	return found, changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "sales.imported",
		SubjectID:  id,
		Details:    details,
	})
}

type signedBy struct {
	ID        int64
	Name      string
	signature []byte
}

// checkSignature returns the registered key that signed the file.
func checkSignature(ctx context.Context, queries *dbgen.Queries, i int, file SalesFile) (signedBy, error) {
	row, err := queries.FindCashierKey(ctx, file.Key)
	if errors.Is(err, pgx.ErrNoRows) {
		return signedBy{}, invalidFile(i, "key", fmt.Sprintf("Kunci kasir %s belum didaftarkan. Minta pemilik mendaftarkannya di halaman Kunci kasir.", file.Key))
	}
	if err != nil {
		return signedBy{}, err
	}
	key, err := parseKey(row.PublicKey)
	if err != nil {
		return signedBy{}, err
	}
	signature, err := decodeBase64(file.Signature)
	if err != nil || !verify(key, SignedText(file), signature) {
		return signedBy{}, invalidFile(i, "signature", "Tanda tangannya tidak cocok, jadi isi file ini sudah diubah sesudah diekspor dari kasir. Ekspor lagi dari POS.")
	}
	return signedBy{ID: row.ID, Name: row.Name, signature: signature}, nil
}

type fileLine struct {
	VariantID *int64
	Code      string
	Name      string
	Price     int64
	Quantity  int32
}

// itemsOf adds up the items with the same code and price, and finds them on the
// menu. A file filled in by hand may only have codes that the menu knows.
func itemsOf(ctx context.Context, queries *dbgen.Queries, i int, file SalesFile) ([]fileLine, error) {
	codes := make([]string, len(file.Items))
	for at, item := range file.Items {
		codes[at] = item.Code
	}
	variants, err := queries.ListVariantsByCode(ctx, codes)
	if err != nil {
		return nil, err
	}
	known := map[string]dbgen.ListVariantsByCodeRow{}
	for _, variant := range variants {
		known[variant.Code] = variant
	}

	var lines []fileLine
	place := map[string]int{}
	for at, item := range file.Items {
		key := fmt.Sprintf("%s %d", item.Code, item.Price)
		if same, found := place[key]; found {
			lines[same].Quantity += item.Quantity
			continue
		}
		line := fileLine{Code: item.Code, Name: strings.TrimSpace(item.Name), Price: item.Price, Quantity: item.Quantity}
		if variant, found := known[item.Code]; found {
			line.VariantID = &variant.ID
			if line.Name == "" {
				line.Name = variant.Name
			}
		} else if file.Key == "" {
			return nil, invalidFile(i, fmt.Sprintf("items[%d].code", at), "Kode ini tidak ada di menu.")
		}
		if line.Name == "" {
			line.Name = item.Code
		}
		place[key] = len(lines)
		lines = append(lines, line)
	}
	return lines, nil
}

// isSame reports whether a day already has what the file says.
func isSame(sale Sale, file SalesFile, key *KeyName, items []fileLine) bool {
	same := (sale.Key == nil) == (key == nil) &&
		(key == nil || sale.Key.Code == key.Code) &&
		sale.Orders == file.Orders &&
		sale.Total == file.Total &&
		sale.Discount == file.Discount &&
		sale.Cash == file.Cash &&
		sale.QRIS == file.QRIS &&
		sale.CancelledOrders == file.Cancelled &&
		sale.CancelledTotal == file.CancelledTotal &&
		equalAmount(sale.Opening, file.Opening) &&
		equalAmount(sale.Closing, file.Closing) &&
		len(sale.Items) == len(items)
	if !same {
		return false
	}
	have := map[string]SoldItem{}
	for _, item := range sale.Items {
		have[fmt.Sprintf("%s %d", item.Code, item.Price)] = item
	}
	for _, item := range items {
		was, found := have[fmt.Sprintf("%s %d", item.Code, item.Price)]
		if !found || was.Quantity != item.Quantity || was.Name != item.Name {
			return false
		}
	}
	return true
}

func equalAmount(a, b *int64) bool {
	return (a == nil) == (b == nil) && (a == nil || *a == *b)
}
