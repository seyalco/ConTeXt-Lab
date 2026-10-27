package workspace

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

func TestConcurrentSaveAndRestart(t *testing.T) {
	store, err := Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	original, err := store.Load()
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for range 2 {
		wg.Add(1)
		go func() { defer wg.Done(); _, err := store.Save(original); results <- err }()
	}
	wg.Wait()
	close(results)
	success, conflict := 0, 0
	for err := range results {
		switch {
		case err == nil:
			success++
		case errors.Is(err, ErrConflict):
			conflict++
		default:
			t.Fatal(err)
		}
	}
	if success != 1 || conflict != 1 {
		t.Fatalf("success=%d conflict=%d", success, conflict)
	}
	reopened, err := Open(store.Dir())
	if err != nil {
		t.Fatal(err)
	}
	loaded, err := reopened.Load()
	if err != nil || loaded.Revision != 1 {
		t.Fatalf("revision=%d err=%v", loaded.Revision, err)
	}
}
func TestCorruptAndFutureDataAreNotOverwritten(t *testing.T) {
	for _, data := range []string{`not JSON`, `{"schema_version":999}`} {
		dir := t.TempDir()
		path := filepath.Join(dir, "workspace.json")
		if err := os.WriteFile(path, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := Open(dir); err == nil {
			t.Fatal("expected invalid data rejection")
		}
		actual, _ := os.ReadFile(path)
		if string(actual) != data {
			t.Fatal("existing data changed")
		}
	}
}
func TestSchemaValidation(t *testing.T) {
	cases := map[string]func(*Workspace){
		"traversal":        func(w *Workspace) { w.Books[0].ID = "../outside" },
		"missing template": func(w *Workspace) { w.Books[0].TemplateID = "absent" },
		"duplicate":        func(w *Workspace) { w.Skills[0].ID = w.Books[0].ID },
		"invalid heading": func(w *Workspace) {
			w.Books[0].Entries[0].Sections[0].Document.Content[0] = Node{Type: "heading", Attrs: &Attributes{Level: 9}}
		},
		"injected node":     func(w *Workspace) { w.Books[0].Entries[0].Sections[0].Document.Content[0].Type = "html" },
		"ambiguous content": func(w *Workspace) { w.Books[0].Body = "unrelated source" },
		"inline block": func(w *Workspace) {
			w.Books[0].Entries[0].Sections[0].Document.Content = []Node{{Type: "text", Text: "bad"}}
		},
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			w := Default()
			mutate(&w)
			if err := w.Validate(); err == nil {
				t.Fatal("expected rejection")
			}
		})
	}
	data, _ := json.Marshal(Default())
	if _, err := Decode(append(data, []byte(` {}`)...)); err == nil {
		t.Fatal("accepted trailing JSON")
	}
}
func TestStructuredExportEscapesTextAndPreservesRawSource(t *testing.T) {
	w := Default()
	w.Books[0].Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{{Type: "paragraph", Content: []Node{{Type: "text", Text: `سلام 50% \stoptext {x} #_&$`, Marks: []Mark{{Type: "strong"}}}}}}}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	source := Content(w.Books[0])
	if strings.Contains(source, `50% \stoptext`) || !strings.Contains(source, `\letterbackslash{}stoptext`) || !strings.Contains(source, "سلام") {
		t.Fatal(source)
	}
	main := Source(w.Books[0], w.Templates[0])
	if strings.Count(main, `\starttext`) != 1 || strings.Count(main, `\stoptext`) != 1 {
		t.Fatal("broken wrapper")
	}
	raw := Book{EntryID: "en", Entries: []Entry{{ID: "en", Sections: []Section{{Kind: "text", Format: "context", Source: `\startMPcode draw origin; \stopMPcode`}}}}}
	if strings.TrimSpace(Content(raw)) != raw.Entries[0].Sections[0].Source {
		t.Fatal("raw source was altered")
	}
}

func TestFiguresAndReferences(t *testing.T) {
	w := Default()
	b := &w.Books[0]
	b.References = []Reference{{ID: "source-1", Title: `A {book}`, Author: "Someone", Year: "2026", URL: "https://example.com/50%"}}
	b.Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{{Type: "paragraph", Content: []Node{{Type: "text", Text: "A claim"}, {Type: "citation", Attrs: &Attributes{ReferenceID: "source-1"}}}}, {Type: "figure", Attrs: &Attributes{AssetID: "11111111111111111111111111111111.png", Caption: "50% {growth}", Width: 80}}}}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	source := Content(*b)
	if !strings.Contains(source, `\footnote{Someone (2026). A \letterleftbrace{}book\letterrightbrace{}`) || !strings.Contains(source, `width=0.80\textwidth`) {
		t.Fatal(source)
	}
	b.References = nil
	if err := w.Validate(); err == nil {
		t.Fatal("accepted missing citation target")
	}
}
