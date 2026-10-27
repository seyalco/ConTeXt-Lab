package build

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func script(t *testing.T, body string) string {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("Linux container-runner fixture")
	}
	path := filepath.Join(t.TempDir(), "podman-fixture")
	if err := os.WriteFile(path, []byte("#!/bin/sh\nif [ \"$1\" = rm ]; then exit 0; fi\n"+body), 0700); err != nil {
		t.Fatal(err)
	}
	return path
}
func TestSandboxCommandAndPDF(t *testing.T) {
	exe := script(t, `network=no
readonly=no
work=
for arg in "$@"; do
 case "$arg" in
  --network=none) network=yes;;
  --read-only) readonly=yes;;
  *:/work:rw,Z) work="${arg%:/work:rw,Z}";;
 esac
done
[ "$network" = yes ] && [ "$readonly" = yes ] || exit 4
[ -f "$work/document.tex" ] || exit 5
printf '%%PDF-1.7\nfixture\n' > "$work/document.pdf"
echo 'fixture compiled'
`)
	root := t.TempDir()
	p := Podman{Image: "local-image", Executable: exe, TempDir: root}
	result, err := p.Build(context.Background(), Input{Source: `\starttext Test \stoptext`})
	if err != nil || !result.Success || !strings.HasPrefix(string(result.PDF), "%PDF-") {
		t.Fatalf("result=%+v err=%v", result, err)
	}
	files, _ := os.ReadDir(root)
	if len(files) != 0 {
		t.Fatal("job directory leaked")
	}
}
func TestFailureAndDeadline(t *testing.T) {
	p := Podman{Image: "local-image", Executable: script(t, "echo 'unknown command'\nexit 1\n")}
	result, err := p.Build(context.Background(), Input{Source: "test"})
	if err != nil || result.Success || !strings.Contains(result.Log, "unknown command") {
		t.Fatalf("result=%+v err=%v", result, err)
	}
	p.Executable = script(t, "exec sleep 10\n")
	p.Timeout = 50 * time.Millisecond
	result, err = p.Build(context.Background(), Input{Source: "test"})
	if err != nil || result.Success || !strings.Contains(result.Log, "cancelled or timed out") {
		t.Fatalf("result=%+v err=%v", result, err)
	}
}
func TestLogCaptureIsBounded(t *testing.T) {
	w := &tailWriter{}
	_, _ = w.Write([]byte(strings.Repeat("a", 200000)))
	_, _ = w.Write([]byte("last error"))
	if len(w.String()) != 65536 || !strings.HasSuffix(w.String(), "last error") {
		t.Fatal("incorrect bounded diagnostics")
	}
}

func TestBuildRejectsAssetTraversal(t *testing.T) {
	p := Podman{Image: "local", Executable: script(t, "exit 0\n")}
	if _, err := p.Build(context.Background(), Input{Source: "test", Files: map[string][]byte{"../workspace.json": []byte("bad")}}); err == nil {
		t.Fatal("accepted escaping build asset")
	}
}
func TestExplicitEngineDiagnostics(t *testing.T) {
	parsed := Diagnostics("tex error       > tex error on line 12 in file ./document.tex: ! Undefined control sequence\ntex error       > tex error on line 12 in file ./document.tex: ! Undefined control sequence")
	if len(parsed) != 1 || parsed[0].Line != 12 || parsed[0].File != "./document.tex" {
		t.Fatalf("%+v", parsed)
	}
}

func TestRunnerCreatesStandardDirectories(t *testing.T) {
	exe := script(t, `for arg in "$@"; do case "$arg" in *:/work:rw,Z) work="${arg%:/work:rw,Z}";; esac; done
[ -f "$work/Setups/layout.tex" ] || exit 4
[ -f "$work/Languages/fa/Sections/intro.tex" ] || exit 5
[ -f "$work/Variants/fa/print/Setups/layout.tex" ] || exit 6
printf '%%PDF-1.7\nfixture\n' > "$work/document.pdf"
`)
	p := Podman{Image: "fixture", Executable: exe}
	result, err := p.Build(context.Background(), Input{Source: "test", Files: map[string][]byte{"Setups/layout.tex": {}, "Languages/fa/Sections/intro.tex": []byte("content"), "Variants/fa/print/Setups/layout.tex": []byte("layout")}})
	if err != nil || !result.Success {
		t.Fatal("nested project failed", err, result.Log)
	}
}
