package products

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// The menu file lists every variant on a row of its own. The back office reads
// the file and sends the rows here.

type MenuRow struct {
	Code     string `json:"code,omitempty" maxLength:"20" doc:"Of a variant that is already there, such as M-0012. Leave it out for a new one"`
	Category string `json:"category" maxLength:"50" doc:"A category that does not exist yet is added"`
	Product  string `json:"product" maxLength:"100"`
	Variant  string `json:"variant,omitempty" maxLength:"50"`
	Price    int64  `json:"price" minimum:"0" maximum:"10000000" doc:"In rupiah. 0 keeps the price there is, or leaves a new variant without one"`
	Active   bool   `json:"active" doc:"The same for every variant of a product"`
}

type MenuImport struct {
	Rows   []MenuRow `json:"rows" maxItems:"2000"`
	DryRun bool      `json:"dryRun,omitempty" doc:"Only say what would change, and save nothing"`
}

// MenuChanges says what a menu file changes. Variants that are not in the file
// stay as they are.
type MenuChanges struct {
	Products      []ProductChange `json:"products" doc:"The ones that are new or different, in the order of the file"`
	Unchanged     int             `json:"unchanged" doc:"How many products in the file stay the same"`
	NewCategories []string        `json:"newCategories"`
}

type ProductChange struct {
	Name        string          `json:"name"`
	Category    string          `json:"category"`
	New         bool            `json:"new"`
	OldName     string          `json:"oldName,omitempty" doc:"Set if it gets another name"`
	OldCategory string          `json:"oldCategory,omitempty" doc:"Set if it moves to another category"`
	Active      bool            `json:"active"`
	Switched    bool            `json:"switched" doc:"Whether it is sold again, or no longer"`
	Variants    []VariantChange `json:"variants" doc:"Only the ones that are new or different"`
}

type VariantChange struct {
	Name     string `json:"name"`
	New      bool   `json:"new"`
	OldName  string `json:"oldName,omitempty" doc:"Set if it gets another name"`
	OldPrice int64  `json:"oldPrice"`
	Price    int64  `json:"price"`
}

var errDryRun = errors.New("dry run")

// importMenu saves the rows of a menu file, all of them or none.
func (s *Service) importMenu(ctx context.Context, by auth.User, input MenuImport) (MenuChanges, error) {
	rows, err := cleanRows(input.Rows)
	if err != nil {
		return MenuChanges{}, err
	}
	var changes MenuChanges
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		run := menuImport{queries: s.queries.WithTx(tx), by: by, rows: rows, categories: map[string]int64{}, claimed: map[int64]bool{}}
		var err error
		if changes, err = run.save(ctx); err != nil {
			return err
		}
		if input.DryRun {
			return errDryRun
		}
		return nil
	})
	if errors.Is(err, errDryRun) {
		err = nil
	}
	return changes, err
}

func invalidRow(i int, field, message string) error {
	return apierror.Invalid(fmt.Sprintf("rows[%d].%s", i, field), message)
}

func cleanRows(rows []MenuRow) ([]MenuRow, error) {
	codes := map[string]bool{}
	for i := range rows {
		row := &rows[i]
		row.Code = strings.ToUpper(strings.TrimSpace(row.Code))
		row.Category = strings.TrimSpace(row.Category)
		row.Product = strings.TrimSpace(row.Product)
		row.Variant = strings.TrimSpace(row.Variant)
		switch {
		case row.Category == "":
			return nil, invalidRow(i, "category", "Wajib diisi.")
		case row.Product == "":
			return nil, invalidRow(i, "product", "Wajib diisi.")
		case row.Price > 0 && row.Price < 100:
			return nil, invalidRow(i, "price", "Minimal 100, atau 0 kalau harganya belum ditentukan.")
		case row.Code != "" && codes[row.Code]:
			return nil, invalidRow(i, "code", "Kode ini sudah dipakai di baris lain.")
		}
		codes[row.Code] = row.Code != ""
	}
	return rows, nil
}

type menuImport struct {
	queries    *dbgen.Queries
	by         auth.User
	rows       []MenuRow
	byCode     map[string]dbgen.ListAllVariantsRow
	categories map[string]int64 // by name in lower case
	claimed    map[int64]bool   // products that a part of the file is about
	changes    MenuChanges
}

func (m *menuImport) save(ctx context.Context) (MenuChanges, error) {
	variants, err := m.queries.ListAllVariants(ctx)
	if err != nil {
		return MenuChanges{}, err
	}
	m.byCode = map[string]dbgen.ListAllVariantsRow{}
	for _, variant := range variants {
		m.byCode[variant.Code] = variant
	}

	// The rows of a product, in the order of the file.
	var groups [][]int
	place := map[string]int{}
	for i, row := range m.rows {
		key := strings.ToLower(row.Product)
		if at, found := place[key]; found {
			groups[at] = append(groups[at], i)
			continue
		}
		place[key] = len(groups)
		groups = append(groups, []int{i})
	}

	// All of them before any is saved, as a name can move from one to another.
	ids := make([]int64, len(groups))
	for i, group := range groups {
		if ids[i], err = m.findProduct(ctx, group); err != nil {
			return MenuChanges{}, err
		}
	}
	m.changes = MenuChanges{Products: []ProductChange{}, NewCategories: []string{}}
	for i, group := range groups {
		if err := m.saveProduct(ctx, group, ids[i]); err != nil {
			return MenuChanges{}, err
		}
	}
	return m.changes, nil
}

// saveProduct saves the rows of one product. Its id is 0 if it is new.
func (m *menuImport) saveProduct(ctx context.Context, group []int, id int64) error {
	first := m.rows[group[0]]
	for _, i := range group[1:] {
		if !strings.EqualFold(m.rows[i].Category, first.Category) {
			return invalidRow(i, "category", "Semua varian satu produk harus di kategori yang sama.")
		}
		if m.rows[i].Active != first.Active {
			return invalidRow(i, "active", "Isi sama untuk semua varian satu produk.")
		}
	}

	categoryID, err := m.category(ctx, first.Category)
	if err != nil {
		return err
	}
	if id == 0 {
		return m.addProduct(ctx, group, categoryID)
	}
	return m.editProduct(ctx, group, id, categoryID)
}

// findProduct returns the product that rows are about, or 0 for a new one. The
// codes say which one, or else the name.
func (m *menuImport) findProduct(ctx context.Context, group []int) (int64, error) {
	var id int64
	for _, i := range group {
		code := m.rows[i].Code
		if code == "" {
			continue
		}
		variant, found := m.byCode[code]
		switch {
		case !found:
			return 0, invalidRow(i, "code", "Kode ini tidak dikenal. Kosongkan untuk menu baru.")
		case !variant.Active:
			return 0, invalidRow(i, "code", "Varian dengan kode ini sudah dihapus. Kosongkan kodenya untuk menambahkannya lagi.")
		case id != 0 && variant.ProductID != id:
			return 0, invalidRow(i, "code", fmt.Sprintf("Kode ini milik produk lain, %s.", variant.Product))
		}
		id = variant.ProductID
	}
	if id == 0 {
		found, err := m.queries.FindProduct(ctx, m.rows[group[0]].Product)
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, nil
		}
		if err != nil {
			return 0, err
		}
		id = found
	}
	if m.claimed[id] {
		return 0, invalidRow(group[0], "product", "Produk ini juga ada di baris lain dengan nama lain. Cek kodenya.")
	}
	m.claimed[id] = true
	return id, nil
}

func (m *menuImport) category(ctx context.Context, name string) (int64, error) {
	key := strings.ToLower(name)
	if id, found := m.categories[key]; found {
		return id, nil
	}
	id, err := m.queries.FindCategory(ctx, name)
	if errors.Is(err, pgx.ErrNoRows) {
		if id, err = m.queries.AddCategory(ctx, name); err != nil {
			return 0, err
		}
		m.changes.NewCategories = append(m.changes.NewCategories, name)
		err = changelog.Add(ctx, m.queries, changelog.Entry{
			EmployeeID: m.by.ID,
			Action:     "category.added",
			SubjectID:  id,
			Details:    map[string]any{"name": name},
		})
	}
	if err != nil {
		return 0, err
	}
	m.categories[key] = id
	return id, nil
}

func (m *menuImport) addProduct(ctx context.Context, group []int, categoryID int64) error {
	first := m.rows[group[0]]
	change := ProductChange{Name: first.Product, Category: first.Category, New: true, Active: first.Active, Variants: []VariantChange{}}
	input := ProductInput{Name: first.Product, CategoryID: categoryID}
	for _, i := range group {
		row := m.rows[i]
		input.Variants = append(input.Variants, VariantInput{Name: row.Variant, Price: row.Price})
		change.Variants = append(change.Variants, VariantChange{Name: row.Variant, New: true, Price: row.Price})
	}
	input, err := m.clean(group, input)
	if err != nil {
		return err
	}
	if !m.by.May(auth.ManagePrices) && slices.ContainsFunc(input.Variants, func(v VariantInput) bool { return v.Price != 0 }) {
		return invalidRow(group[0], "price", errMayNotSetPrices.Detail+" Isi 0 untuk menu baru.")
	}
	change.Variants = variantNames(change.Variants, input.Variants)

	id, err := addProduct(ctx, m.queries, m.by, input)
	if err != nil {
		return atRow(err, group[0])
	}
	if !first.Active {
		before, err := m.queries.LockProduct(ctx, id)
		if err != nil {
			return err
		}
		if err := switchProduct(ctx, m.queries, m.by, id, before, false); err != nil {
			return err
		}
	}
	m.changes.Products = append(m.changes.Products, change)
	return nil
}

func (m *menuImport) editProduct(ctx context.Context, group []int, id, categoryID int64) error {
	first := m.rows[group[0]]
	before, err := m.queries.LockProduct(ctx, id)
	if err != nil {
		return err
	}
	variants, err := m.queries.ListVariants(ctx, &id)
	if err != nil {
		return err
	}

	// Rows with a code first, so that a name cannot take the variant of a code.
	used := map[int64]bool{}
	ids := make([]int64, len(group))
	for at, i := range group {
		if code := m.rows[i].Code; code != "" {
			ids[at] = m.byCode[code].ID
			used[ids[at]] = true
		}
	}
	for at, i := range group {
		if ids[at] != 0 {
			continue
		}
		for _, variant := range variants {
			if !used[variant.ID] && strings.EqualFold(variant.Name, m.rows[i].Variant) {
				ids[at] = variant.ID
				used[variant.ID] = true
				break
			}
		}
	}
	// A product of one kind keeps no name for it, see clean.
	if len(group) == 1 && ids[0] == 0 && len(variants) == 1 {
		ids[0] = variants[0].ID
		used[ids[0]] = true
	}

	input := ProductInput{Name: first.Product, CategoryID: categoryID}
	for at, i := range group {
		input.Variants = append(input.Variants, VariantInput{ID: ids[at], Name: m.rows[i].Variant, Price: m.rows[i].Price})
	}
	byID := map[int64]dbgen.ProductVariant{}
	for _, variant := range variants {
		byID[variant.ID] = variant
		if !used[variant.ID] {
			input.Variants = append(input.Variants, VariantInput{ID: variant.ID, Name: variant.Name, Price: variant.Price})
		}
	}
	input, err = m.clean(group, input)
	if err != nil {
		return err
	}

	change := ProductChange{Name: input.Name, Category: first.Category, Active: first.Active, Variants: []VariantChange{}}
	edited := before.Name != input.Name || !strings.EqualFold(before.Category, first.Category)
	if before.Name != input.Name {
		change.OldName = before.Name
	}
	if !strings.EqualFold(before.Category, first.Category) {
		change.OldCategory = before.Category
	} else {
		change.Category = before.Category
	}
	for at, variant := range input.Variants[:len(group)] {
		if variant.ID == 0 {
			change.Variants = append(change.Variants, VariantChange{Name: variant.Name, New: true, Price: variant.Price})
			continue
		}
		was := byID[variant.ID]
		price := cmp.Or(variant.Price, was.Price)
		if was.Name == variant.Name && was.Price == price {
			continue
		}
		if price != was.Price && !m.by.May(auth.ManagePrices) {
			return invalidRow(group[at], "price", errMayNotSetPrices.Detail)
		}
		one := VariantChange{Name: variant.Name, OldPrice: was.Price, Price: price}
		if was.Name != variant.Name {
			one.OldName = was.Name
		}
		change.Variants = append(change.Variants, one)
	}
	if slices.ContainsFunc(change.Variants, func(v VariantChange) bool { return v.New && v.Price != 0 }) && !m.by.May(auth.ManagePrices) {
		return invalidRow(group[0], "price", errMayNotSetPrices.Detail+" Isi 0 untuk varian baru.")
	}

	if edited || len(change.Variants) > 0 {
		if err := editProduct(ctx, m.queries, m.by, id, before, input); err != nil {
			return atRow(err, group[0])
		}
	}
	change.Switched = before.Active != first.Active
	if err := switchProduct(ctx, m.queries, m.by, id, before, first.Active); err != nil {
		return err
	}
	if edited || change.Switched || len(change.Variants) > 0 {
		m.changes.Products = append(m.changes.Products, change)
	} else {
		m.changes.Unchanged++
	}
	return nil
}

// clean checks the product as the form would, but points at the rows.
func (m *menuImport) clean(group []int, input ProductInput) (ProductInput, error) {
	if len(input.Variants) > 20 {
		return input, invalidRow(group[0], "product", "Satu produk paling banyak punya 20 varian.")
	}
	return input, atRowOf(group, func() error {
		var err error
		input, err = input.clean()
		return err
	})
}

// variantNames takes the names that clean gave, such as none if there is one.
func variantNames(changes []VariantChange, input []VariantInput) []VariantChange {
	for i := range changes {
		changes[i].Name = input[i].Name
	}
	return changes
}

// atRow moves a mistake about the product to the row it came from.
func atRow(err error, row int) error {
	var problem *apierror.Error
	if errors.As(err, &problem) && len(problem.Fields) == 1 && problem.Fields[0].Name == "name" {
		return invalidRow(row, "product", problem.Detail)
	}
	return err
}

// atRowOf moves a mistake about a variant to the row it came from.
func atRowOf(group []int, check func() error) error {
	err := check()
	var problem *apierror.Error
	if !errors.As(err, &problem) || len(problem.Fields) != 1 {
		return err
	}
	var at int
	if _, scanErr := fmt.Sscanf(problem.Fields[0].Name, "variants[%d].name", &at); scanErr == nil {
		if at < len(group) {
			return invalidRow(group[at], "variant", problem.Detail)
		}
		return invalidRow(group[0], "code", "Produk ini sudah ada di menu. Isi kode varian yang lama supaya tidak ada yang dobel.")
	}
	return atRow(err, group[0])
}
