// Package config reads the server's settings from environment variables.
package config

import (
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

const defaultHTTPAddr = "127.0.0.1:8080"

// The database driver reads these itself. Checking them here turns a missing
// one into a clear message instead of a failed login.
var databaseVars = []string{"PGHOST", "PGDATABASE", "PGUSER", "PGPASSWORD"}

type Config struct {
	HTTPAddr string
}

// Load reads the settings. If envFile is not empty, it fills in variables that
// are not already set.
func Load(envFile string) (Config, error) {
	if envFile != "" {
		if err := godotenv.Load(envFile); err != nil {
			return Config{}, fmt.Errorf("read settings file: %w", err)
		}
	}

	var missing []string
	for _, name := range databaseVars {
		if os.Getenv(name) == "" {
			missing = append(missing, name)
		}
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("missing settings: %s", strings.Join(missing, ", "))
	}

	cfg := Config{HTTPAddr: os.Getenv("HTTP_ADDR")}
	if cfg.HTTPAddr == "" {
		cfg.HTTPAddr = defaultHTTPAddr
	}
	return cfg, nil
}
