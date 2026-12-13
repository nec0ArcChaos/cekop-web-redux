package auth

import (
	"encoding/base64"
	"errors"
	"testing"

	"golang.org/x/crypto/argon2"
)

func TestPasswordMatches(t *testing.T) {
	hash := hashPassword("kopi susu gula aren")
	if hash == hashPassword("kopi susu gula aren") {
		t.Error("the same password gives the same hash twice")
	}

	tests := map[string]struct {
		password string
		hash     string
		want     bool
	}{
		"right password": {"kopi susu gula aren", hash, true},
		"wrong password": {"kopi susu gula batu", hash, false},
		"other settings": {"kopi", weakHash("kopi"), true},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			got, err := passwordMatches(tt.password, tt.hash)
			if err != nil {
				t.Fatal(err)
			}
			if got != tt.want {
				t.Errorf("matches = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestPasswordMatchesReportsDamagedHash(t *testing.T) {
	for _, hash := range []string{"", "kopi", "$argon2id$v=19$m=19456,t=2,p=1$salt", "$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$"} {
		if _, err := passwordMatches("kopi", hash); !errors.Is(err, errBadHash) {
			t.Errorf("hash %q: error = %v, want %v", hash, err, errBadHash)
		}
	}
}

// weakHash uses other settings than hashPassword does.
func weakHash(password string) string {
	salt := []byte("eight or more")
	key := argon2.IDKey([]byte(password), salt, 1, 64, 1, 32)
	encode := base64.RawStdEncoding.EncodeToString
	return "$argon2id$v=19$m=64,t=1,p=1$" + encode(salt) + "$" + encode(key)
}
