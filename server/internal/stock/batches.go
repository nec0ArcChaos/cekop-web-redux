package stock

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errBatchNotFound = apierror.New(http.StatusNotFound, "Batch ini tidak ditemukan.")
	errBatchChanged  = apierror.New(http.StatusConflict, "Batch ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
)

// Batch is a recipe that is mixed at once, such as a litre of base for eight
// cups. It has no stock of its own: what is sold takes its share of the
// ingredients.
type Batch struct {
	ID       int64        `json:"id"`
	Version  int32        `json:"version" doc:"Goes up with every edit. Send it along to make the next one"`
	Name     string       `json:"name"`
	Unit     StockUnit    `json:"unit" doc:"What the batch makes"`
	Yield    float64      `json:"yield" doc:"How much one batch makes, in the unit"`
	Active   bool         `json:"active" doc:"Whether it can still be chosen for a recipe"`
	Lines    []RecipeLine `json:"lines" doc:"What goes into one batch, in order"`
	UsedIn   []BatchName  `json:"usedIn" doc:"The batches that are still made whose recipe has it"`
	Cost     int64        `json:"cost" doc:"What the ingredients of one batch cost now, in rupiah, at what each cost on average"`
	Unpriced []string     `json:"unpriced" doc:"The ingredients it takes that were never bought, which count as Rp0"`
}

type BatchInput struct {
	Name  string            `json:"name" maxLength:"100"`
	Unit  StockUnit         `json:"unit"`
	Yield float64           `json:"yield" exclusiveMinimum:"0" maximum:"10000000" doc:"How much one batch makes. Has at most three decimals"`
	Lines []RecipeLineInput `json:"lines" minItems:"1" maxItems:"50" doc:"What goes into one batch. Another batch can go in, unless it has this one in it"`
}

// BatchEdit has the version that was on the user's screen.
type BatchEdit struct {
	Version int32 `json:"version"`
	BatchInput
}

// clean returns the name and the yield as they will be saved. The lines are
// checked against what can go in.
func (in BatchInput) clean() (BatchInput, error) {
	in.Name = oneLine(in.Name)
	if in.Name == "" {
		return in, apierror.Invalid("name", "Wajib diisi.")
	}
	in.Yield = round(in.Yield)
	if in.Yield <= 0 {
		return in, apierror.Invalid("yield", "Harus lebih dari 0.")
	}
	return in, nil
}

func (s *Service) batches(ctx context.Context) ([]Batch, error) {
	c, err := loadCatalog(ctx, s.queries)
	if err != nil {
		return nil, err
	}
	levels, err := levelsToday(ctx, s.queries)
	if err != nil {
		return nil, err
	}
	list := make([]Batch, len(c.batches))
	for i, row := range c.batches {
		list[i] = c.describeBatch(row, levels)
	}
	return list, nil
}

func (c catalog) describeBatch(row dbgen.Batch, levels map[int64]level) Batch {
	lines := make([]RecipeLine, len(c.lines[row.ID]))
	for i, line := range c.lines[row.ID] {
		lines[i] = c.line(line.IngredientID, line.InnerBatchID, line.Quantity)
	}
	described := Batch{
		ID:      row.ID,
		Version: row.Version,
		Name:    row.Name,
		Unit:    StockUnit(row.Unit),
		Yield:   row.Yield,
		Active:  row.Active,
		Lines:   lines,
		UsedIn: c.usedIn(func(line dbgen.BatchLine) bool {
			return line.InnerBatchID != nil && *line.InnerBatchID == row.ID
		}),
	}
	described.Cost, described.Unpriced = c.cost(c.recipeOf(row.ID), levels)
	return described
}

func getBatch(ctx context.Context, queries *dbgen.Queries, id int64) (Batch, error) {
	c, err := loadCatalog(ctx, queries)
	if err != nil {
		return Batch{}, err
	}
	row, found := c.batch[id]
	if !found {
		return Batch{}, errBatchNotFound
	}
	levels, err := levelsToday(ctx, queries)
	if err != nil {
		return Batch{}, err
	}
	return c.describeBatch(row, levels), nil
}

func (s *Service) addBatch(ctx context.Context, by auth.User, input BatchInput) (Batch, error) {
	input, err := input.clean()
	if err != nil {
		return Batch{}, err
	}
	var added Batch
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockRecipes(ctx); err != nil {
			return err
		}
		c, err := loadCatalog(ctx, queries)
		if err != nil {
			return err
		}
		// Nothing has a new batch in it yet, so it cannot go round in a circle.
		lines, err := c.checkLines(input.Lines, nil)
		if err != nil {
			return err
		}
		id, err := queries.AddBatch(ctx, dbgen.AddBatchParams{Name: input.Name, Unit: string(input.Unit), Yield: input.Yield})
		if err != nil {
			return batchNameTaken(err)
		}
		if err := saveBatchLines(ctx, queries, id, lines); err != nil {
			return err
		}
		err = changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "batch.added",
			SubjectID:  id,
			Details: map[string]any{
				"name":  input.Name,
				"yield": fmt.Sprintf("%s %s", formatAmount(input.Yield), input.Unit),
				"lines": c.describe(lines),
			},
		})
		if err != nil {
			return err
		}
		added, err = getBatch(ctx, queries, id)
		return err
	})
	return added, err
}

func (s *Service) editBatch(ctx context.Context, by auth.User, id int64, edit BatchEdit) (Batch, error) {
	input, err := edit.clean()
	if err != nil {
		return Batch{}, err
	}
	var edited Batch
	err = s.changeBatch(ctx, id, func(queries *dbgen.Queries, before dbgen.Batch, c catalog) error {
		if before.Version != edit.Version {
			return errBatchChanged
		}
		was := c.recipeOf(id)
		lines, err := c.checkLines(input.Lines, keptLines(was))
		if err != nil {
			return err
		}
		for i, line := range lines {
			if line.BatchID == id {
				return apierror.Invalid(lineField(i, line), "Batch tidak bisa memakai dirinya sendiri.")
			}
			if line.BatchID != 0 && c.reaches(line.BatchID, id) {
				return apierror.Invalid(lineField(i, line), c.batch[line.BatchID].Name+" sudah memakai batch ini, jadi tidak bisa dipakai di sini.")
			}
		}

		err = queries.EditBatch(ctx, dbgen.EditBatchParams{ID: id, Name: input.Name, Unit: string(input.Unit), Yield: input.Yield})
		if err != nil {
			return batchNameTaken(err)
		}
		if err := queries.DeleteBatchLines(ctx, id); err != nil {
			return err
		}
		if err := saveBatchLines(ctx, queries, id, lines); err != nil {
			return err
		}

		changes := changelog.Changed(map[string]changelog.Change{
			"name":  {From: before.Name, To: input.Name},
			"unit":  {From: before.Unit, To: string(input.Unit)},
			"yield": {From: before.Yield, To: input.Yield},
			"lines": {From: c.describe(was), To: c.describe(lines)},
		})
		if len(changes) > 0 {
			err := changelog.Add(ctx, queries, changelog.Entry{
				EmployeeID: by.ID,
				Action:     "batch.edited",
				SubjectID:  id,
				Details:    map[string]any{"name": input.Name, "changes": changes},
			})
			if err != nil {
				return err
			}
		}
		edited, err = getBatch(ctx, queries, id)
		return err
	})
	return edited, err
}

// setBatchActive stops offering a batch for recipes, or offers it again.
// Recipes that have it keep it.
func (s *Service) setBatchActive(ctx context.Context, by auth.User, id int64, active bool) error {
	return s.changeBatch(ctx, id, func(queries *dbgen.Queries, before dbgen.Batch, _ catalog) error {
		if before.Active == active {
			return nil
		}
		err := queries.SetBatchActive(ctx, dbgen.SetBatchActiveParams{ID: id, Active: active})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     switchAction("batch", active),
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name},
		})
	})
}

func saveBatchLines(ctx context.Context, queries *dbgen.Queries, batchID int64, lines []RecipeLineInput) error {
	rows := make([]dbgen.AddBatchLinesParams, len(lines))
	for i, line := range lines {
		rows[i] = dbgen.AddBatchLinesParams{
			BatchID:      batchID,
			Position:     int16(i),
			IngredientID: idOrNil(line.IngredientID),
			InnerBatchID: idOrNil(line.BatchID),
			Quantity:     line.Quantity,
		}
	}
	_, err := queries.AddBatchLines(ctx, rows)
	return err
}

// changeBatch runs a transaction that gets the batch as it was before, with
// everything recipes can use. Other changes to recipes wait until it is done.
func (s *Service) changeBatch(ctx context.Context, id int64, run func(*dbgen.Queries, dbgen.Batch, catalog) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockRecipes(ctx); err != nil {
			return err
		}
		before, err := queries.LockBatch(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errBatchNotFound
		}
		if err != nil {
			return err
		}
		c, err := loadCatalog(ctx, queries)
		if err != nil {
			return err
		}
		return run(queries, before, c)
	})
}

func batchNameTaken(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok && problem.ConstraintName == "batches_name_idx" {
		return apierror.Invalid("name", "Sudah ada batch dengan nama ini. Cek juga yang tidak dipakai lagi.")
	}
	return err
}
