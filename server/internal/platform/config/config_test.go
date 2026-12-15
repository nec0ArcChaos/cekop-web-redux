package config

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func setDatabaseVars(t *testing.T) {
	t.Helper()
	for _, name := range databaseVars {
		t.Setenv(name, "value")
	}
}

func TestLoadUsesLocalAddressByDefault(t *testing.T) {
	setDatabaseVars(t)
	t.Setenv("HTTP_ADDR", "")
	t.Setenv("GATEWAY_ADDR", "")
	t.Setenv("GATEWAY_ORIGINS", "")

	cfg, err := Load("")
	if err != nil {
		t.Fatal(err)
	}
	if cfg.HTTPAddr != defaultHTTPAddr {
		t.Errorf("HTTPAddr = %q, want %q", cfg.HTTPAddr, defaultHTTPAddr)
	}
	if cfg.GatewayAddr != defaultGatewayAddr {
		t.Errorf("GatewayAddr = %q, want %q", cfg.GatewayAddr, defaultGatewayAddr)
	}
	if !slices.Equal(cfg.GatewayOrigins, defaultGatewayOrigins) {
		t.Errorf("GatewayOrigins = %q, want %q", cfg.GatewayOrigins, defaultGatewayOrigins)
	}
}

func TestLoadReadsTheAddressesOfTheWebsite(t *testing.T) {
	setDatabaseVars(t)
	t.Setenv("GATEWAY_ORIGINS", " https://Cerita-Kopi.cekop.workers.dev/ ,, http://localhost:3000")

	cfg, err := Load("")
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"https://cerita-kopi.cekop.workers.dev", "http://localhost:3000"}
	if !slices.Equal(cfg.GatewayOrigins, want) {
		t.Errorf("GatewayOrigins = %q, want %q", cfg.GatewayOrigins, want)
	}
}

func TestLoadRefusesWhatIsNoWebsite(t *testing.T) {
	setDatabaseVars(t)
	for _, origin := range []string{
		"cerita-kopi.cekop.workers.dev",
		"https://cerita-kopi.cekop.workers.dev/reservasi",
		"https://cerita-kopi.cekop.workers.dev?ref=1",
		"https://admin@cerita-kopi.cekop.workers.dev",
		"ftp://cerita-kopi.cekop.workers.dev",
		"https://",
	} {
		t.Setenv("GATEWAY_ORIGINS", "http://localhost:3000,"+origin)
		_, err := Load("")
		if err == nil || !strings.Contains(err.Error(), "GATEWAY_ORIGINS: \""+origin) {
			t.Errorf("%s: error %v", origin, err)
		}
	}
}

func TestLoadNamesMissingSettings(t *testing.T) {
	setDatabaseVars(t)
	t.Setenv("PGUSER", "")
	t.Setenv("PGPASSWORD", "")

	_, err := Load("")
	if err == nil {
		t.Fatal("expected an error")
	}
	if !strings.Contains(err.Error(), "PGUSER, PGPASSWORD") {
		t.Errorf("error %q does not name the missing settings", err)
	}
}

func TestLoadKeepsVariablesThatAreAlreadySet(t *testing.T) {
	setDatabaseVars(t)
	t.Setenv("HTTP_ADDR", "0.0.0.0:9000")

	envFile := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(envFile, []byte("HTTP_ADDR=127.0.0.1:1111\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := Load(envFile)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.HTTPAddr != "0.0.0.0:9000" {
		t.Errorf("HTTPAddr = %q, want the value that was already set", cfg.HTTPAddr)
	}
}
