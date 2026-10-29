package build

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestCompilerPrerequisites(t *testing.T) {
	if (Podman{}).Check(context.Background()).Ready {
		t.Fatal("unconfigured compiler reported ready")
	}
	if (Podman{Image: "local", Executable: "/missing/podman"}).Check(context.Background()).Ready {
		t.Fatal("missing runner reported ready")
	}
	script := filepath.Join(t.TempDir(), "podman")
	for _, tc := range []struct {
		code  string
		ready bool
	}{{"0", true}, {"1", false}} {
		if err := os.WriteFile(script, []byte("#!/bin/sh\n[ \"$1 $2 $3\" = \"image exists local\" ] || exit 2\nexit "+tc.code+"\n"), 0700); err != nil {
			t.Fatal(err)
		}
		if got := (Podman{Image: "local", Executable: script}).Check(context.Background()); got.Ready != tc.ready {
			t.Fatal(got)
		}
	}
}
