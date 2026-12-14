package reservations

import (
	"regexp"
	"strings"
)

var (
	text      = regexp.MustCompile(`[\pL@]`)
	notDigits = regexp.MustCompile(`\D`)

	indonesianMobile = regexp.MustCompile(`^628\d{8,11}$`)
	anyNumber        = regexp.MustCompile(`^[1-9]\d{7,14}$`)
)

// cleanWhatsApp turns a number into what a link to WhatsApp needs: only digits,
// starting with the country code. Numbers without one are Indonesian. It returns
// false if this cannot be a number, and leaves an empty one empty.
func cleanWhatsApp(number string) (string, bool) {
	number = strings.TrimSpace(number)
	if number == "" {
		return "", true
	}
	if text.MatchString(number) {
		return "", false
	}

	// Numbers copied from WhatsApp have invisible characters around them, so
	// everything else is simply left out.
	digits := notDigits.ReplaceAllString(number, "")
	if !strings.Contains(number, "+") {
		if local, ok := strings.CutPrefix(digits, "0"); ok {
			digits = "62" + local
		} else if strings.HasPrefix(digits, "8") {
			digits = "62" + digits
		}
	}
	// Some people write +62 0812, with a zero too many.
	if local, ok := strings.CutPrefix(digits, "620"); ok {
		digits = "62" + local
	}

	if strings.HasPrefix(digits, "62") {
		return digits, indonesianMobile.MatchString(digits)
	}
	return digits, anyNumber.MatchString(digits)
}
