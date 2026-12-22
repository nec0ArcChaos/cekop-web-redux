package sales

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// Only owners manage the keys. Whoever can add one can make files that look
// like they come from the POS.

var (
	errKeyThere  = apierror.New(http.StatusConflict, "Kunci kasir ini sudah terdaftar.")
	errKeyGone   = apierror.New(http.StatusNotFound, "Kunci kasir ini sudah dihapus.")
	errNotAKey   = apierror.Invalid("publicKey", "Ini bukan kunci kasir dari POS. Unduh lagi file kuncinya di halaman Data di POS.")
	errWrongCode = apierror.Invalid("code", "Kode kunci di file tidak cocok dengan kuncinya. Unduh lagi file kuncinya di halaman Data di POS.")
)

// CashierKey belongs to a POS tablet, which signs the sales files with it.
type CashierKey struct {
	ID      int64     `json:"id"`
	Code    string    `json:"code" doc:"Such as 1A2B-3C4D-5E6F-7A8B, as the POS shows it"`
	Name    string    `json:"name"`
	AddedBy string    `json:"addedBy" doc:"Name of the employee who registered it"`
	AddedAt time.Time `json:"addedAt"`
}

// CashierKeyInput comes from the key file that the POS exports.
type CashierKeyInput struct {
	Name      string `json:"name" maxLength:"50" doc:"Which tablet it is, such as Tablet kasir"`
	Code      string `json:"code" maxLength:"19" doc:"The code in the file, which has to match the key"`
	PublicKey string `json:"publicKey" maxLength:"200" doc:"SubjectPublicKeyInfo in base64"`
}

func (s *Service) listKeys(ctx context.Context) ([]CashierKey, error) {
	rows, err := s.queries.ListCashierKeys(ctx)
	if err != nil {
		return nil, err
	}
	keys := make([]CashierKey, len(rows))
	for i, row := range rows {
		keys[i] = CashierKey{ID: row.ID, Code: row.Code, Name: row.Name, AddedBy: row.AddedBy, AddedAt: row.AddedAt}
	}
	return keys, nil
}

func (s *Service) addKey(ctx context.Context, by auth.User, input CashierKeyInput) error {
	name := strings.TrimSpace(input.Name)
	if name == "" {
		return apierror.Invalid("name", "Wajib diisi.")
	}
	spki, err := decodeBase64(input.PublicKey)
	if err != nil {
		return errNotAKey
	}
	if _, err := parseKey(spki); err != nil {
		return errNotAKey
	}
	code := keyCode(spki)
	if !strings.EqualFold(strings.TrimSpace(input.Code), code) {
		return errWrongCode
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddCashierKey(ctx, dbgen.AddCashierKeyParams{Code: code, Name: name, PublicKey: spki, AddedBy: by.ID})
		if problem, ok := errors.AsType[*pgconn.PgError](err); ok && problem.ConstraintName == "cashier_keys_code_idx" {
			return errKeyThere
		}
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "cashier_key.added",
			SubjectID:  id,
			Details:    map[string]any{"code": code, "name": name},
		})
	})
}

// removeKey stops files signed with the key from being imported. What was
// imported with it stays.
func (s *Service) removeKey(ctx context.Context, by auth.User, id int64) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		removed, err := queries.RemoveCashierKey(ctx, dbgen.RemoveCashierKeyParams{ID: id, RemovedBy: by.ID})
		if errors.Is(err, pgx.ErrNoRows) {
			return errKeyGone
		}
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "cashier_key.removed",
			SubjectID:  id,
			Details:    map[string]any{"code": removed.Code, "name": removed.Name},
		})
	})
}
