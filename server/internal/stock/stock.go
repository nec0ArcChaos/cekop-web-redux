// Package stock keeps what the café has of each ingredient, and the recipes
// that use them up. A batch is mixed at once and only exists as a recipe, so a
// sale takes its share of the ingredients straight away.
package stock

import (
	"math"
	"strconv"
	"strings"
	"unicode"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
)

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// StockUnit is what an amount is counted in. Ingredients are weighed, measured
// or counted; a batch can also make portions.
type StockUnit string

const (
	Gram       StockUnit = "g"
	Millilitre StockUnit = "ml"
	Piece      StockUnit = "pcs"
	Portion    StockUnit = "porsi"
)

func (StockUnit) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{string(Gram), string(Millilitre), string(Piece), string(Portion)}}
}

// round keeps the three decimals that the database keeps.
func round(quantity float64) float64 {
	return math.Round(quantity*1000) / 1000
}

// formatAmount writes a quantity for the change log, such as 1000 or 12.5.
func formatAmount(quantity float64) string {
	return strconv.FormatFloat(quantity, 'f', -1, 64)
}

// oneLine returns typed text as it is saved: on one line, without characters
// that cannot be seen, such as NUL, which PostgreSQL refuses.
func oneLine(text string) string {
	visible := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, text)
	return strings.Join(strings.Fields(visible), " ")
}
