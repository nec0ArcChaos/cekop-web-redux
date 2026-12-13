package auth

import (
	"context"
	"net"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

const cookieName = "cerita_kopi_session"

// Register adds the routes for logging in and for the user's own account.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "log-in",
		Method:      http.MethodPost,
		Path:        "/login",
		Summary:     "Log in",
		Metadata:    Public(),
	}, s.handleLogin)

	huma.Register(api, huma.Operation{
		OperationID: "log-out",
		Method:      http.MethodPost,
		Path:        "/logout",
		Summary:     "Log out",
		Metadata:    SignedIn(),
	}, s.handleLogout)

	huma.Register(api, huma.Operation{
		OperationID: "get-me",
		Method:      http.MethodGet,
		Path:        "/me",
		Summary:     "Get the user who is logged in",
		Metadata:    SignedIn(),
	}, s.handleMe)

	huma.Register(api, huma.Operation{
		OperationID: "change-my-password",
		Method:      http.MethodPut,
		Path:        "/me/password",
		Summary:     "Change your own password",
		Metadata:    SignedIn(),
	}, s.handleChangePassword)
}

type loginInput struct {
	Body struct {
		Username string `json:"username" minLength:"1" maxLength:"50"`
		Password string `json:"password" minLength:"1" maxLength:"200"`
	}
	connection
}

type userOutput struct {
	SetCookie http.Cookie `header:"Set-Cookie" hidden:"true"`
	Body      User
}

func (s *Service) handleLogin(ctx context.Context, input *loginInput) (*userOutput, error) {
	user, token, err := s.logIn(ctx, input.Body.Username, input.Body.Password, input.address)
	if err != nil {
		return nil, err
	}
	return &userOutput{
		SetCookie: sessionCookie(token, int(sessionLimit.Seconds()), input.encrypted),
		Body:      user,
	}, nil
}

type logoutOutput struct {
	SetCookie http.Cookie `header:"Set-Cookie" hidden:"true"`
}

func (s *Service) handleLogout(ctx context.Context, input *struct{ connection }) (*logoutOutput, error) {
	if err := s.logOut(ctx, CurrentUser(ctx)); err != nil {
		return nil, err
	}
	return &logoutOutput{SetCookie: sessionCookie("", -1, input.encrypted)}, nil
}

type meOutput struct {
	Body User
}

func (s *Service) handleMe(ctx context.Context, _ *struct{}) (*meOutput, error) {
	return &meOutput{Body: CurrentUser(ctx)}, nil
}

type changePasswordInput struct {
	Body struct {
		CurrentPassword string      `json:"currentPassword,omitempty" maxLength:"200" doc:"Not needed if it is temporary"`
		NewPassword     NewPassword `json:"newPassword"`
	}
}

func (s *Service) handleChangePassword(ctx context.Context, input *changePasswordInput) (*struct{}, error) {
	return nil, s.changePassword(ctx, CurrentUser(ctx), input.Body.CurrentPassword, string(input.Body.NewPassword))
}

// connection holds what a handler needs to know about how the request arrived.
type connection struct {
	address   string
	encrypted bool
}

func (c *connection) Resolve(ctx huma.Context) []error {
	c.address, _, _ = net.SplitHostPort(ctx.RemoteAddr())
	c.encrypted = ctx.TLS() != nil
	return nil
}

func sessionCookie(token string, maxAge int, encrypted bool) http.Cookie {
	return http.Cookie{
		Name:     cookieName,
		Value:    token,
		Path:     "/api",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   encrypted,
		SameSite: http.SameSiteStrictMode,
	}
}
