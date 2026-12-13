package auth

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/danielgtaylor/huma/v2"
)

const (
	passwordMinLength = 10
	passwordMaxLength = 200
)

var usernameRule = regexp.MustCompile(`^[a-z0-9._-]{3,30}$`)

// NewPassword is a password that someone chooses in one of the apps. As a type
// of its own, it has the same rules in every form.
type NewPassword string

func (NewPassword) Schema(huma.Registry) *huma.Schema {
	shortest, longest := passwordMinLength, passwordMaxLength
	return &huma.Schema{Type: huma.TypeString, MinLength: &shortest, MaxLength: &longest}
}

// CheckPassword has the rules of NewPassword for the terminal.
func CheckPassword(password string) error {
	if length := utf8.RuneCountInString(password); length < passwordMinLength || length > passwordMaxLength {
		return fmt.Errorf("a password has %d to %d characters", passwordMinLength, passwordMaxLength)
	}
	return nil
}

// CleanUsername removes what phones like to add: a capital letter or a space.
func CleanUsername(username string) string {
	return strings.ToLower(strings.TrimSpace(username))
}

func CheckUsername(username string) error {
	if !usernameRule.MatchString(username) {
		return errors.New("a username has 3 to 30 characters: a-z, 0-9, dot, dash and underscore")
	}
	return nil
}

func CheckName(name string) error {
	if name == "" {
		return errors.New("the name cannot be empty")
	}
	return nil
}
