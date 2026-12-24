// Package apierror defines what the API returns when something goes wrong. The
// apps show these texts as they are, so they are in Indonesian.
package apierror

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/validation"
)

type Error struct {
	Status int          `json:"status" doc:"HTTP status code"`
	Detail string       `json:"detail" doc:"What went wrong, ready to show to the user"`
	Fields []FieldError `json:"fields,omitempty" doc:"Fields of the form that need another look"`
}

type FieldError struct {
	Name    string `json:"name" doc:"Name of the field in the request body"`
	Message string `json:"message" doc:"Ready to show next to the field"`
}

func (e *Error) Error() string  { return e.Detail }
func (e *Error) GetStatus() int { return e.Status }

func New(status int, detail string) *Error {
	return &Error{Status: status, Detail: detail}
}

// Invalid points at one field that only the server can check.
func Invalid(field, message string) *Error {
	return &Error{
		Status: http.StatusUnprocessableEntity,
		Detail: message,
		Fields: []FieldError{{Name: field, Message: message}},
	}
}

// Huma creates its errors with these functions, such as the ones for invalid
// input. Its own version repeats the input, which can be a password, and
// includes the text of unexpected errors.
func init() {
	huma.NewError = newError
	huma.NewErrorWithContext = func(ctx huma.Context, status int, detail string, errs ...error) huma.StatusError {
		if status >= http.StatusInternalServerError && ctx.Context().Err() == nil {
			slog.Error("request failed", "operation", ctx.Operation().OperationID, "error", errors.Join(errs...))
		}
		return newError(status, detail, errs...)
	}

	validation.MsgExpectedInteger = "Isi dengan angka bulat."
	validation.MsgExpectedMinimumNumber = "Minimal %.0f."
	validation.MsgExpectedMaximumNumber = "Maksimal %.0f."
	validation.MsgExpectedExclusiveMinimumNumber = "Harus lebih dari %.0f."
	validation.MsgExpectedMinLength = "Minimal %d karakter."
	validation.MsgExpectedMaxLength = "Maksimal %d karakter."
}

func newError(status int, detail string, errs ...error) huma.StatusError {
	if status >= http.StatusInternalServerError {
		return New(status, "Ada gangguan di server. Coba lagi sebentar lagi.")
	}

	e := New(status, detail)
	for _, err := range errs {
		if field, ok := errors.AsType[*huma.ErrorDetail](err); ok {
			e.Detail = "Ada isian yang belum benar."
			e.Fields = append(e.Fields, FieldError{
				Name:    strings.TrimPrefix(field.Location, "body."),
				Message: field.Message,
			})
		}
	}
	return e
}
