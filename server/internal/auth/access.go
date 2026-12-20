package auth

import (
	"context"
	"errors"
	"net/http"
	"slices"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/platform/apierror"
)

// access says who may use a route.
type access struct {
	public      bool
	ownerOnly   bool
	permissions []Permission // one of these, or empty if the route needs none
}

func (a access) allows(user User) bool {
	if a.ownerOnly {
		return user.Owner
	}
	return len(a.permissions) == 0 || slices.ContainsFunc(a.permissions, user.May)
}

const accessKey = "access"

// Public is for routes that work without logging in. Every route sets one of
// these rules as its Metadata, and a route without a rule is refused.
func Public() map[string]any { return map[string]any{accessKey: access{public: true}} }

// SignedIn is for routes that every employee may use.
func SignedIn() map[string]any { return map[string]any{accessKey: access{}} }

// Require is for routes that need a permission, or one of several.
func Require(permission Permission, others ...Permission) map[string]any {
	return map[string]any{accessKey: access{permissions: append(others, permission)}}
}

// OwnerOnly is for routes that cannot be opened up to another role, because
// whoever may use them could do everything else as well.
func OwnerOnly() map[string]any { return map[string]any{accessKey: access{ownerOnly: true}} }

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
		rule, ok := ctx.Operation().Metadata[accessKey].(access)
		if !ok {
			huma.WriteErr(api, ctx, http.StatusInternalServerError, "", errors.New("route has no access rule"))
			return
		}
		if rule.public {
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
		if !rule.allows(user) {
			huma.WriteErr(api, ctx, http.StatusForbidden, "Kamu tidak punya akses untuk ini.")
			return
		}
		next(huma.WithValue(ctx, userKey{}, user))
	}
}

// unattendedHeader comes with what a page asks by itself while nobody touches
// it. That does not count as using the back office.
const unattendedHeader = "Unattended"

func (s *Service) userFromCookie(ctx huma.Context) (User, error) {
	cookie, err := huma.ReadCookie(ctx, cookieName)
	if err != nil {
		return User{}, errSignedOut
	}
	return s.findUser(ctx.Context(), cookie.Value, ctx.Header(unattendedHeader) == "")
}
