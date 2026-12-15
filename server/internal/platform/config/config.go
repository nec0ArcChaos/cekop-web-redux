// Package config reads the server's settings from environment variables.
package config

import (
	"fmt"
	"net/url"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

const (
	defaultHTTPAddr    = "127.0.0.1:8080"
	defaultGatewayAddr = "127.0.0.1:8081"
)

// The website during development, with pnpm dev:landing and with
// pnpm preview:landing.
var defaultGatewayOrigins = []string{"http://localhost:3000", "http://localhost:8787"}

// The database driver reads these itself. Checking them here turns a missing
// one into a clear message instead of a failed login.
var databaseVars = []string{"PGHOST", "PGDATABASE", "PGUSER", "PGPASSWORD"}

type Config struct {
	HTTPAddr string
	// Where the website sends reservations to, see internal/gateway.
	GatewayAddr string
	// The addresses of the website in lower case, such as
	// https://cerita-kopi.cekop.workers.dev.
	GatewayOrigins []string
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

	origins, err := parseOrigins(os.Getenv("GATEWAY_ORIGINS"))
	if err != nil {
		return Config{}, err
	}
	return Config{
		HTTPAddr:       valueOr(os.Getenv("HTTP_ADDR"), defaultHTTPAddr),
		GatewayAddr:    valueOr(os.Getenv("GATEWAY_ADDR"), defaultGatewayAddr),
		GatewayOrigins: origins,
	}, nil
}

func valueOr(value, otherwise string) string {
	if value == "" {
		return otherwise
	}
	return value
}

// parseOrigins reads addresses separated by commas.
func parseOrigins(text string) ([]string, error) {
	if strings.TrimSpace(text) == "" {
		return defaultGatewayOrigins, nil
	}
	var origins []string
	for written := range strings.SplitSeq(text, ",") {
		written = strings.TrimSpace(written)
		if written == "" {
			continue
		}
		address, err := url.Parse(written)
		if err != nil || !isOrigin(address) {
			return nil, fmt.Errorf("GATEWAY_ORIGINS: %q is not the address of a website, such as https://cerita-kopi.cekop.workers.dev", written)
		}
		origins = append(origins, strings.ToLower(address.Scheme+"://"+address.Host))
	}
	return origins, nil
}

// isOrigin reports whether an address has only a scheme and a host, which is
// what a browser sends. A path is a mistake.
func isOrigin(address *url.URL) bool {
	web := address.Scheme == "http" || address.Scheme == "https"
	onlyHost := address.User == nil && strings.TrimSuffix(address.Path, "/") == "" &&
		address.RawQuery == "" && address.Fragment == ""
	return web && address.Host != "" && onlyHost
}
