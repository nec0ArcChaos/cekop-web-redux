// Package auth lets employees log in and decides what they may use.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

const (
	idleLimit    = 12 * time.Hour     // a session ends after this long without use
	sessionLimit = 7 * 24 * time.Hour // and after this long in any case
)

var (
	errSignedOut  = apierror.New(http.StatusUnauthorized, "Sesi kamu sudah berakhir. Silakan masuk lagi.")
	errWrongLogin = apierror.New(http.StatusUnauthorized, "Username atau password salah.")
)

type Service struct {
	db       *pgxpool.Pool
	queries  *dbgen.Queries
	attempts attempts

	// unknownUserHash is compared when the username does not exist. Otherwise a
	// quicker answer would show which usernames do.
	unknownUserHash string
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{
		db:              db,
		queries:         dbgen.New(db),
		unknownUserHash: hashPassword(rand.Text()),
	}
}

// User is the employee who is logged in.
type User struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Username string `json:"username"`
	Role     string `json:"role" doc:"Name of the role"`

	PasswordTemporary bool         `json:"passwordTemporary" doc:"Whether the user still has to choose a password. Nothing else is allowed until then"`
	Owner             bool         `json:"owner" doc:"Whether the user may do everything"`
	Permissions       []Permission `json:"permissions"`

	tokenHash []byte
}

// May reports whether the user has a permission.
func (u User) May(permission Permission) bool { return slices.Contains(u.Permissions, permission) }

// logIn returns the user and the token for the cookie. Address is where the
// request came from.
func (s *Service) logIn(ctx context.Context, username, password, address string) (User, string, error) {
	username = CleanUsername(username)

	from := source{username: username, address: address}
	if wait := s.attempts.start(from); wait > 0 {
		slog.Warn("too many failed logins", "address", address)
		return User{}, "", tooManyAttempts(wait)
	}

	employee, err := s.queries.GetCredentials(ctx, username)
	if errors.Is(err, pgx.ErrNoRows) {
		employee.PasswordHash = s.unknownUserHash
	} else if err != nil {
		return User{}, "", err
	}
	matches, err := passwordMatches(password, employee.PasswordHash)
	if err != nil {
		return User{}, "", err
	}
	if !matches {
		return User{}, "", errWrongLogin
	}
	s.attempts.succeed(from)

	if err := s.queries.DeleteExpiredSessions(ctx); err != nil {
		return User{}, "", err
	}
	token := rand.Text()
	err = s.queries.CreateSession(ctx, dbgen.CreateSessionParams{
		TokenHash:  hashToken(token),
		EmployeeID: employee.ID,
		ExpiresAt:  sessionEnd(time.Now()),
	})
	if err != nil {
		return User{}, "", err
	}

	user, err := s.findUser(ctx, token, true)
	return user, token, err
}

// findUser returns the user a token belongs to. The session lasts longer if it
// is really in use.
func (s *Service) findUser(ctx context.Context, token string, inUse bool) (User, error) {
	hash := hashToken(token)
	session, err := s.queries.GetSession(ctx, hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, errSignedOut
	}
	if err != nil {
		return User{}, err
	}

	// Once a minute is enough, instead of a write on every request.
	if end := sessionEnd(session.CreatedAt); inUse && end.Sub(session.ExpiresAt) > time.Minute {
		err := s.queries.ExtendSession(ctx, dbgen.ExtendSessionParams{TokenHash: hash, ExpiresAt: end})
		if err != nil {
			return User{}, err
		}
	}

	user := User{
		ID:                session.EmployeeID,
		Name:              session.Name,
		Username:          session.Username,
		Role:              session.Role,
		PasswordTemporary: session.PasswordTemporary,
		Permissions:       []Permission{},
		tokenHash:         hash,
	}
	if !session.PasswordTemporary {
		user.Owner = session.IsOwner
		user.Permissions = Granted(session.IsOwner, session.Permissions)
	}
	return user, nil
}

func (s *Service) logOut(ctx context.Context, user User) error {
	return s.queries.DeleteSession(ctx, user.tokenHash)
}

// changePassword also logs the user out everywhere else.
func (s *Service) changePassword(ctx context.Context, user User, current, next string) error {
	hash, err := s.queries.GetPasswordHash(ctx, user.ID)
	if err != nil {
		return err
	}
	// Someone with a temporary password has just used it to log in.
	if !user.PasswordTemporary {
		if err := s.confirmPassword(user, current, hash); err != nil {
			return err
		}
	}
	same, err := passwordMatches(next, hash)
	if err != nil {
		return err
	}
	if same {
		return apierror.Invalid("newPassword", "Password baru harus beda dari yang lama.")
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		err := queries.SetPasswordHash(ctx, dbgen.SetPasswordHashParams{ID: user.ID, PasswordHash: hashPassword(next)})
		if err != nil {
			return err
		}
		return queries.DeleteOtherSessions(ctx, dbgen.DeleteOtherSessionsParams{
			EmployeeID: user.ID,
			TokenHash:  user.tokenHash,
		})
	})
}

// confirmPassword makes sure that it is really the user at the keyboard.
func (s *Service) confirmPassword(user User, password, hash string) error {
	from := source{username: user.Username}
	if wait := s.attempts.start(from); wait > 0 {
		return tooManyAttempts(wait)
	}
	matches, err := passwordMatches(password, hash)
	if err != nil {
		return err
	}
	if !matches {
		return apierror.Invalid("currentPassword", "Password saat ini salah.")
	}
	s.attempts.succeed(from)
	return nil
}

func hashToken(token string) []byte {
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}

// sessionEnd is when a session that began at start ends if it is not used again.
func sessionEnd(start time.Time) time.Time {
	end, last := time.Now().Add(idleLimit), start.Add(sessionLimit)
	if last.Before(end) {
		return last
	}
	return end
}

func tooManyAttempts(wait time.Duration) error {
	left := fmt.Sprintf("%.0f detik", math.Ceil(wait.Seconds()))
	if wait > time.Minute {
		left = fmt.Sprintf("%.0f menit", math.Ceil(wait.Minutes()))
	}
	return apierror.New(http.StatusTooManyRequests, "Terlalu banyak percobaan. Coba lagi dalam "+left+".")
}
