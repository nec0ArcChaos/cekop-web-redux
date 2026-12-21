// Package products manages the menu: what the café sells, and for how much.
package products

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errNotFound        = apierror.New(http.StatusNotFound, "Produk ini tidak ditemukan.")
	errVariantNotFound = apierror.New(http.StatusNotFound, "Varian ini sudah dihapus.")
	errChanged         = apierror.New(http.StatusConflict, "Produk ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
	errMayNotSetPrices = apierror.New(http.StatusForbidden, "Kamu tidak punya akses untuk mengatur harga.")
	errWrongCategory   = apierror.Invalid("categoryId", "Kategori ini tidak bisa dipilih lagi. Pilih yang lain.")
)

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// Category is a part of the menu, such as coffee or food.
type Category struct {
	ID       int64     `json:"id"`
	Name     string    `json:"name"`
	Products []Product `json:"products" doc:"By name. The ones that are no longer sold are here too"`
}

type Product struct {
	ID       int64     `json:"id"`
	Version  int32     `json:"version" doc:"Goes up with every edit. Send it along to make the next one"`
	Name     string    `json:"name"`
	Active   bool      `json:"active" doc:"Whether the café still sells it"`
	Variants []Variant `json:"variants" doc:"What customers choose between, such as hot or iced. There is at least one"`
}

type Variant struct {
	ID      int64  `json:"id"`
	Code    string `json:"code" doc:"Never changes, such as M-0012. The menu file and the POS know the variant by it"`
	Name    string `json:"name" doc:"Empty if it is the only one"`
	Price   int64  `json:"price" doc:"In rupiah. 0 if nobody has set it, so it cannot be sold yet"`
	SoldOut bool   `json:"soldOut"`
}

// ProductInput is what someone fills in about a product.
type ProductInput struct {
	Name       string         `json:"name" maxLength:"100"`
	CategoryID int64          `json:"categoryId"`
	Variants   []VariantInput `json:"variants" minItems:"1" maxItems:"20" doc:"All of them. One that is missing is removed"`
}

type VariantInput struct {
	ID    int64  `json:"id,omitempty" doc:"Leave it out to add a new one"`
	Name  string `json:"name" maxLength:"50" doc:"Only needed if there is more than one"`
	Price int64  `json:"price,omitempty" minimum:"100" maximum:"10000000" doc:"In rupiah, for users who may set prices. Leave it out to keep it"`
}

// ProductEdit has the version that was on the user's screen. If someone else has
// changed the product since, their variants would be removed without it.
type ProductEdit struct {
	Version int32 `json:"version"`
	ProductInput
}

// clean returns the input as it will be saved.
func (in ProductInput) clean() (ProductInput, error) {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return in, apierror.Invalid("name", "Wajib diisi.")
	}
	if len(in.Variants) == 1 {
		in.Variants[0].Name = ""
		return in, nil
	}
	taken := map[string]bool{}
	for i := range in.Variants {
		name := strings.TrimSpace(in.Variants[i].Name)
		field := fmt.Sprintf("variants[%d].name", i)
		if name == "" {
			return in, apierror.Invalid(field, "Wajib diisi.")
		}
		if taken[strings.ToLower(name)] {
			return in, apierror.Invalid(field, "Nama ini sudah dipakai varian lain.")
		}
		taken[strings.ToLower(name)] = true
		in.Variants[i].Name = name
	}
	return in, nil
}

// menu returns everything, by category.
func (s *Service) menu(ctx context.Context) ([]Category, error) {
	// Something new can be added in between. In this order, it is only missing
	// until the next time.
	categories, err := s.queries.ListCategories(ctx)
	if err != nil {
		return nil, err
	}
	products, err := s.queries.ListProducts(ctx)
	if err != nil {
		return nil, err
	}
	variants, err := s.queries.ListVariants(ctx, nil)
	if err != nil {
		return nil, err
	}

	byProduct := map[int64][]Variant{}
	for _, row := range variants {
		byProduct[row.ProductID] = append(byProduct[row.ProductID], Variant{
			ID:      row.ID,
			Code:    row.Code,
			Name:    row.Name,
			Price:   row.Price,
			SoldOut: row.SoldOut,
		})
	}
	menu := make([]Category, len(categories))
	for i, category := range categories {
		menu[i] = Category{ID: category.ID, Name: category.Name, Products: []Product{}}
		for _, row := range products {
			if row.CategoryID == category.ID {
				menu[i].Products = append(menu[i].Products, Product{
					ID:       row.ID,
					Version:  row.Version,
					Name:     row.Name,
					Active:   row.Active,
					Variants: byProduct[row.ID],
				})
			}
		}
	}
	return menu, nil
}
