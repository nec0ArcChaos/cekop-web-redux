package reservations

import "testing"

func TestPlainText(t *testing.T) {
	tests := map[string]struct {
		text  string
		lines bool
		want  string
	}{
		"spaces around it":            {"  Rina \n", false, "Rina"},
		"NUL, which PostgreSQL hates": {"Ri\x00na", false, "Rina"},
		"other invisible characters":  {"Ri\x1bna\x7f", false, "Rina"},
		"lines in one line":           {"Jl. Kenanga 5\nBandung", false, "Jl. Kenanga 5 Bandung"},
		"a tab":                       {"Kopi\tsusu", false, "Kopi susu"},
		"lines from Windows":          {"Capek.\r\nBanget.", true, "Capek.\nBanget."},
		"lines from old Macs":         {"Capek.\rBanget.", true, "Capek.\nBanget."},
		"an empty line in a story":    {"Capek.\n\nBanget.", true, "Capek.\n\nBanget."},
		"emoji made of several":       {"Lelah \U0001F469\u200d\U0001F4BB", false, "Lelah \U0001F469\u200d\U0001F4BB"},
		"only invisible characters":   {"\x00\x01 ", true, ""},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			if got := plainText(tt.text, tt.lines); got != tt.want {
				t.Errorf("plainText(%q) = %q, want %q", tt.text, got, tt.want)
			}
		})
	}
}
