package reservations

import (
	"strings"
	"unicode"
)

var lineBreaks = strings.NewReplacer("\r\n", "\n", "\r", "\n")

// plainText returns text as it is saved: without spaces around it, and without
// characters that cannot be seen, such as NUL, which PostgreSQL refuses. Line
// breaks stay if the text may have more than one line.
func plainText(text string, lines bool) string {
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		switch {
		case r == '\n' && lines:
			return r
		case r == '\n' || r == '\t':
			return ' '
		case unicode.IsControl(r):
			return -1
		}
		return r
	}, lineBreaks.Replace(text)))
}
