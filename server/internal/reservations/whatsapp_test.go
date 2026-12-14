package reservations

import "testing"

func TestCleanWhatsApp(t *testing.T) {
	for written, want := range map[string]string{
		"":                  "",
		"0812-3456-7890":    "6281234567890",
		" 0812 3456 7890 ":  "6281234567890",
		"+62 812-3456-7890": "6281234567890",
		"62812.3456.7890":   "6281234567890",
		"81234567890":       "6281234567890",
		"+62 0812 3456 789": "628123456789",
		"0811 234 567":      "62811234567",
		"0895-3512-34567":   "62895351234567",
		"+65 8123 4567":     "6581234567",
		"+1 (415) 555-2671": "14155552671",

		// Copied from WhatsApp.
		"‪+62 812‑3456‑7890‬": "6281234567890",
		"+62 812-3456-7890":   "6281234567890",
	} {
		if got, ok := cleanWhatsApp(written); !ok || got != want {
			t.Errorf("%q = %q, %v, want %q", written, got, ok, want)
		}
	}

	for _, wrong := range []string{
		"0812",
		"0812-3456-789012", // too long
		"0812-3456-7890 / 0813-1111-2222",
		"021-555-1234", // a landline
		"0812-3456-789o",
		"rina@example.com",
		"-",
		"+0812 3456 7890", // no country starts with 0
	} {
		if got, ok := cleanWhatsApp(wrong); ok {
			t.Errorf("%q is accepted as %q", wrong, got)
		}
	}
}
