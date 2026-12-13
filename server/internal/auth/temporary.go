package auth

import (
	"context"
	"crypto/rand"
	"encoding/base32"

	"ceritakopi/server/internal/dbgen"
)

// readable has no l, o, 0 or 1, because those are easily mixed up.
var readable = base32.NewEncoding("abcdefghijkmnpqrstuvwxyz23456789")

// NewTemporaryPassword returns a password for a new account, and its hash. It
// only serves to log in once, because people choose their own after that.
func NewTemporaryPassword() (password, hash string) {
	random := make([]byte, 10)
	rand.Read(random) // never returns an error
	text := readable.EncodeToString(random)

	password = text[:4] + "-" + text[4:8] + "-" + text[8:12]
	return password, hashPassword(password)
}

// ResetPassword gives an employee a temporary password and logs them out
// everywhere. The queries can be part of a larger change.
func (s *Service) ResetPassword(ctx context.Context, queries *dbgen.Queries, id int64, username string) (string, error) {
	password, hash := NewTemporaryPassword()
	err := queries.SetPasswordHash(ctx, dbgen.SetPasswordHashParams{
		ID:                id,
		PasswordHash:      hash,
		PasswordTemporary: true,
	})
	if err != nil {
		return "", err
	}
	if err := queries.DeleteEmployeeSessions(ctx, id); err != nil {
		return "", err
	}
	// Whoever needs this has probably tried several wrong passwords.
	s.attempts.forget(username)
	return password, nil
}
