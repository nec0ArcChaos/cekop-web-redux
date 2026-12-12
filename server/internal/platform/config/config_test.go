package config

import (
	"os"
	"path/filepath"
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

	cfg, err := Load("")
	if err != nil {
		t.Fatal(err)
	}
	if cfg.HTTPAddr != defaultHTTPAddr {
		t.Errorf("HTTPAddr = %q, want %q", cfg.HTTPAddr, defaultHTTPAddr)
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
