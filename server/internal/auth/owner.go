package auth

import (
	"cmp"
	"context"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/dbgen"
)

// The functions in this file are for the terminal. The owner's account has to
// exist before anyone can log in, and nobody in the back office can help an
// owner who forgot the password.

// Owners returns the usernames of everyone with the owner's role.
func (s *Service) Owners(ctx context.Context) ([]string, error) {
	return s.queries.ListOwnerUsernames(ctx)
}

func (s *Service) CreateOwner(ctx context.Context, name, username, password string) error {
	if err := cmp.Or(CheckName(name), CheckUsername(username), CheckPassword(password)); err != nil {
		return err
	}
	return s.queries.CreateOwner(ctx, dbgen.CreateOwnerParams{
		Name:         name,
		Username:     username,
		PasswordHash: hashPassword(password),
	})
}

// ResetOwnerPassword also logs the owner out everywhere. If another owner had
// switched the account off, it works again.
func (s *Service) ResetOwnerPassword(ctx context.Context, username, password string) error {
	if err := CheckPassword(password); err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.SetOwnerPasswordHash(ctx, dbgen.SetOwnerPasswordHashParams{
			Username:     username,
			PasswordHash: hashPassword(password),
		})
		if err != nil {
			return err
		}
		return queries.DeleteEmployeeSessions(ctx, id)
	})
}
