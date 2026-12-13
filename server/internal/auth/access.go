package auth

import (
	"context"
	"errors"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/platform/apierror"
)

type access int

const (
	public access = iota + 1
	signedIn
)

const accessKey = "access"

// Public is for routes that work without logging in. Every route sets one of
// these rules as its Metadata, and a route without a rule is refused.
func Public() map[string]any { return map[string]any{accessKey: public} }

// SignedIn is for routes that every employee may use.
func SignedIn() map[string]any { return map[string]any{accessKey: signedIn} }

// HasAccessRule reports whether a route says who may use it.
func HasAccessRule(route *huma.Operation) bool {
	_, ok := route.Metadata[accessKey].(access)
	return ok
}

type userKey struct{}

// CurrentUser returns who sent the request. It panics on public routes, where
// that is not known.
func CurrentUser(ctx context.Context) User {
	return ctx.Value(userKey{}).(User)
}

// CheckAccess runs before every route and applies its access rule.
func (s *Service) CheckAccess(api huma.API) func(huma.Context, func(huma.Context)) {
	return func(ctx huma.Context, next func(huma.Context)) {
		if !HasAccessRule(ctx.Operation()) {
			huma.WriteErr(api, ctx, http.StatusInternalServerError, "", errors.New("route has no access rule"))
			return
		}
		if ctx.Operation().Metadata[accessKey] == public {
			next(ctx)
			return
		}

		user, err := s.userFromCookie(ctx)
		if problem, ok := errors.AsType[*apierror.Error](err); ok {
			huma.WriteErr(api, ctx, problem.Status, problem.Detail)
			return
		}
		if err != nil {
			huma.WriteErr(api, ctx, http.StatusInternalServerError, "", err)
			return
		}
		next(huma.WithValue(ctx, userKey{}, user))
	}
}

func (s *Service) userFromCookie(ctx huma.Context) (User, error) {
	cookie, err := huma.ReadCookie(ctx, cookieName)
	if err != nil {
		return User{}, errSignedOut
	}
	return s.findUser(ctx.Context(), cookie.Value)
}
