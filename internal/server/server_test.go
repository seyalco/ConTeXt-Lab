package server

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/seyalco/ConTeXt-Lab/internal/app"
	"github.com/seyalco/ConTeXt-Lab/internal/build"
	"github.com/seyalco/ConTeXt-Lab/internal/workspace"
)

type fakeRunner struct {
	fail   bool
	source string
}

func (f *fakeRunner) Build(_ context.Context, source string) (build.Result, error) {
	f.source = source
	return build.Result{Success: !f.fail, Log: "test runner", PDF: []byte("%PDF-1.7 test fixture")}, nil
}
func fixture(t *testing.T) (http.Handler, *fakeRunner) {
	t.Helper()
	store, err := workspace.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	runner := &fakeRunner{}
	return New(app.New(store, runner), fstest.MapFS{"index.html": {Data: []byte("<!doctype html><title>ConTeXt Lab</title>")}}, "127.0.0.1:3000", ""), runner
}
func call(h http.Handler, method, path string, data []byte) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "http://127.0.0.1:3000"+path, bytes.NewReader(data))
	req.Header.Set("Content-Type", "application/json")
	out := httptest.NewRecorder()
	h.ServeHTTP(out, req)
	return out
}
func TestAPIAndConflict(t *testing.T) {
	h, _ := fixture(t)
	initial := call(h, "GET", "/api/workspace", nil)
	if initial.Code != 200 {
		t.Fatal(initial.Body.String())
	}
	var w workspace.Workspace
	if err := json.Unmarshal(initial.Body.Bytes(), &w); err != nil {
		t.Fatal(err)
	}
	w.Books[0].Title = "My book"
	data, _ := json.Marshal(w)
	if got := call(h, "PUT", "/api/workspace", data); got.Code != 200 {
		t.Fatal(got.Body.String())
	}
	if got := call(h, "PUT", "/api/workspace", data); got.Code != 409 {
		t.Fatalf("stale write: %d", got.Code)
	}
	if got := call(h, "PUT", "/api/workspace", append(data, []byte(" {}")...)); got.Code != 400 {
		t.Fatal("accepted trailing JSON")
	}
	if got := call(h, "GET", "/api/missing", nil); got.Code != 404 {
		t.Fatal("unknown API returned app shell")
	}
}
func TestSourceBuildAndFailedBuildKeepsPDF(t *testing.T) {
	h, runner := fixture(t)
	source := call(h, "GET", "/api/source/welcome", nil)
	if source.Code != 200 || !strings.Contains(source.Body.String(), `\starttext`) {
		t.Fatal(source.Body.String())
	}
	result := call(h, "POST", "/api/build", []byte(`{"book_id":"welcome","revision":0}`))
	if result.Code != 200 {
		t.Fatal(result.Body.String())
	}
	if !strings.Contains(runner.source, "Your words belong here") {
		t.Fatal("runner received wrong snapshot")
	}
	pdf := call(h, "GET", "/api/pdf/welcome", nil)
	if pdf.Code != 200 || !strings.HasPrefix(pdf.Body.String(), "%PDF-") {
		t.Fatal(pdf.Body.String())
	}
	runner.fail = true
	result = call(h, "POST", "/api/build", []byte(`{"book_id":"welcome","revision":0}`))
	if result.Code != 200 || !strings.Contains(result.Body.String(), `"success":false`) {
		t.Fatal(result.Body.String())
	}
	if got := call(h, "GET", "/api/pdf/welcome", nil); got.Body.String() != pdf.Body.String() {
		t.Fatal("failed build replaced successful PDF")
	}
	if got := call(h, "POST", "/api/build", []byte(`{"book_id":"welcome","revision":9}`)); got.Code != 409 {
		t.Fatal("stale build was accepted")
	}
}
func TestGuardsAndEmbeddedUI(t *testing.T) {
	h, _ := fixture(t)
	for _, kind := range []string{"host", "origin", "fetch-site"} {
		t.Run(kind, func(t *testing.T) {
			r := httptest.NewRequest("GET", "http://127.0.0.1:3000/api/workspace", nil)
			switch kind {
			case "host":
				r.Host = "evil.example"
			case "origin":
				r.Header.Set("Origin", "https://evil.example")
			case "fetch-site":
				r.Header.Set("Sec-Fetch-Site", "cross-site")
			}
			out := httptest.NewRecorder()
			h.ServeHTTP(out, r)
			if out.Code != 403 {
				t.Fatalf("status %d", out.Code)
			}
		})
	}
	ui := call(h, "GET", "/", nil)
	if ui.Code != 200 || !strings.Contains(ui.Body.String(), "ConTeXt Lab") {
		t.Fatal(ui.Body.String())
	}
	if ui.Header().Get("Content-Security-Policy") == "" {
		t.Fatal("missing CSP")
	}
	r := httptest.NewRequest("PUT", "http://127.0.0.1:3000/api/workspace", io.NopCloser(strings.NewReader(`{}`)))
	out := httptest.NewRecorder()
	h.ServeHTTP(out, r)
	if out.Code != 400 {
		t.Fatal("accepted non-JSON content type")
	}
}
