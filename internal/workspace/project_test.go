package workspace

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func multilingualProject() Workspace {
	w := Default()
	w.Templates[0].Languages = append(w.Templates[0].Languages, LanguageProfile{ID: "fa", Name: "Persian", Code: "fa", Direction: "rtl"})
	w.Templates[0].Outputs = append(w.Templates[0].Outputs, OutputProfile{ID: "pocket", Name: "Pocket", PaperSize: "custom", WidthMM: 120, HeightMM: 190})
	w.Books[0].Entries = append(w.Books[0].Entries, Entry{ID: "fa", Name: "فارسی", LanguageID: "fa", Sections: []Section{{ID: "intro", Title: "آغاز", Kind: "chapter", Format: "context", Source: "PERSIAN_BODY_ONLY"}}})
	w.Books[0].Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{{Type: "paragraph", Content: []Node{{Type: "text", Text: "ENGLISH_BODY_ONLY"}}}}}
	return w
}
func TestStandardProjectLanguageAndOutputIsolation(t *testing.T) {
	w := multilingualProject()
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	b, design := w.Books[0], w.Templates[0]
	p := StandardProject(b, design, "book")
	for path := range p.Files {
		if !ValidProjectFile(path) {
			t.Fatalf("invalid generated path %s", path)
		}
	}
	if strings.Contains(p.Main, "Languages/fa/") || !strings.Contains(p.Main, "Languages/en/Sections/body.tex") {
		t.Fatal("selected entry leaked another language", p.Main)
	}
	if !strings.Contains(string(p.Files["Languages/fa/Sections/intro.tex"]), "PERSIAN_BODY_ONLY") {
		t.Fatal("missing independent language page")
	}
	for _, name := range []string{"Setups/layout.tex", "Setups/typography.tex", "Sources/references.json", "Variants/fa/print/main.tex"} {
		if _, ok := p.Files[name]; !ok {
			t.Fatal("missing", name)
		}
	}
	if !strings.Contains(string(p.Files["Variants/en/print/Setups/layout.tex"]), `\setuppapersize[A4]`) || !strings.Contains(string(p.Files["Variants/en/pocket/Setups/layout.tex"]), "width=120mm,height=190mm") {
		t.Fatal("profile sizes not independent")
	}
	if strings.Contains(string(p.Files["Setups/layout.tex"]), "BODY_ONLY") {
		t.Fatal("content mixed with setup")
	}
	b.EntryID = "fa"
	b.OutputID = "pocket"
	p = StandardProject(b, design, "book")
	if strings.Contains(p.Main, "Languages/en/") || !strings.Contains(p.Main, "Variants/fa/pocket/Setups/layout.tex") {
		t.Fatal("wrong selected variant")
	}
	for _, bad := range []string{"../main.tex", "Languages/../Sections/x.tex", "Variants/en/../../main.tex", "Sources/Images/evil.svg", "Setups/unknown.tex"} {
		if ValidProjectFile(bad) {
			t.Fatal("unsafe path", bad)
		}
	}
}
func TestCoverPreviewExcludesBodyAndUsesTemplateDefaults(t *testing.T) {
	w := multilingualProject()
	b, design := w.Books[0], w.Templates[0]
	b.Entries[0].Cover = Cover{Enabled: true, Title: "Author cover"}
	design.CoverDefaults = Cover{Title: "Template cover"}
	design.AuthorDefaults = Author{Name: "TEMPLATE_AUTHOR"}
	for _, target := range []string{"cover", "template-cover"} {
		p := StandardProject(b, design, target)
		for path, data := range p.Files {
			if bytes.Contains(data, []byte("BODY_ONLY")) {
				t.Fatalf("%s leaked author body in %s", target, path)
			}
		}
		title := "Author cover"
		if target == "template-cover" {
			title = "Template cover"
		}
		if !strings.Contains(string(p.Files["Languages/en/Sections/cover.tex"]), title) {
			t.Fatal("wrong cover fields")
		}
		if strings.Contains(p.Main, "Sections/body.tex") {
			t.Fatal("body included in cover preview")
		}
	}
}
func TestComponentsKeepDefinitionOutsideSections(t *testing.T) {
	w := Default()
	w.Templates[0].Components = []Component{{ID: "energy", Name: "Energy", Kind: "formula", Source: "E=mc^2"}}
	w.Books[0].Entries[0].Sections[0].Document.Content = append(w.Books[0].Entries[0].Sections[0].Document.Content, Node{Type: "component", Attrs: &Attributes{ComponentID: "energy", Label: "Energy"}})
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	p := StandardProject(w.Books[0], w.Templates[0], "book")
	body := string(p.Files["Languages/en/Sections/body.tex"])
	if strings.Contains(body, "mc^2") || !strings.Contains(body, `\getvalue{lab:component:energy}`) || !strings.Contains(string(p.Files["Setups/formulas.tex"]), "mc^2") {
		t.Fatal("component definitions mixed with content")
	}
	w.Templates[0].Components = nil
	if err := w.Validate(); err == nil {
		t.Fatal("accepted broken component binding")
	}
}
func TestLegacyMigrationPreservesContentAndBacksUpExactBytes(t *testing.T) {
	for _, mode := range []string{"structured", "source"} {
		t.Run(mode, func(t *testing.T) {
			old := Default()
			old.SchemaVersion = 1
			old.Revision = 7
			b := &old.Books[0]
			b.Mode = mode
			b.Body = `\externalfigure[11111111111111111111111111111111.png] می‌نویسم`
			b.Document = b.Entries[0].Sections[0].Document
			b.Entries = nil
			b.EntryID = ""
			b.OutputID = ""
			if mode == "structured" {
				b.Body = ""
			} else {
				b.Document = nil
			}
			design := &old.Templates[0]
			design.Setup = `\setuppapersize[A5]`
			design.Setups = SetupFiles{}
			design.Outputs = nil
			design.Languages = nil
			design.Workflow = nil
			data, _ := json.MarshalIndent(old, "", "  ")
			dir := t.TempDir()
			path := filepath.Join(dir, "workspace.json")
			if err := os.WriteFile(path, data, 0600); err != nil {
				t.Fatal(err)
			}
			store, err := Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			w, err := store.Load()
			if err != nil {
				t.Fatal(err)
			}
			actual, _ := os.ReadFile(path)
			if !bytes.Equal(data, actual) {
				t.Fatal("read rewrote old workspace")
			}
			section := w.Books[0].Entries[0].Sections[0]
			if mode == "source" && (section.Source != b.Body || len(w.Books[0].Images) != 1) {
				t.Fatal("raw content or image attachment lost")
			}
			if mode == "structured" && section.Document == nil {
				t.Fatal("document lost")
			}
			if w.Templates[0].Setups.Components != design.Setup || w.Revision != 7 {
				t.Fatal("setup or revision lost")
			}
			saved, err := store.Save(w)
			if err != nil || saved.Revision != 8 {
				t.Fatal("save failed", err)
			}
			backups, _ := filepath.Glob(filepath.Join(dir, "workspace-v1-backup-*.json"))
			if len(backups) != 1 {
				t.Fatal("missing migration backup")
			}
			backup, _ := os.ReadFile(backups[0])
			if !bytes.Equal(data, backup) {
				t.Fatal("backup changed original bytes")
			}
		})
	}
}

func TestCustomCoverFieldsAreEscapedAndLanguageSpecific(t *testing.T) {
	w := multilingualProject()
	w.Templates[0].CoverDefaults.Fields = map[string]string{"institution": "Template institute", "link": "Default link"}
	w.Books[0].Entries[0].Cover = Cover{Enabled: true, Fields: map[string]string{"institution": "English & 50%"}}
	w.Books[0].Entries[1].Cover = Cover{Enabled: true, Fields: map[string]string{"institution": "Persian institute"}}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	p := StandardProject(w.Books[0], w.Templates[0], "book")
	en := string(p.Files["Languages/en/Sections/cover.tex"])
	fa := string(p.Files["Languages/fa/Sections/cover.tex"])
	if !strings.Contains(en, `\setvariables[labcover][institution={English \letterampersand{} 50\letterpercent{}}]`) || !strings.Contains(en, "Default link") || strings.Contains(en, "Persian institute") || !strings.Contains(fa, "Persian institute") {
		t.Fatal(en, fa)
	}
	p = StandardProject(w.Books[0], w.Templates[0], "template-cover")
	if !strings.Contains(string(p.Files["Languages/en/Sections/cover.tex"]), "Template institute") {
		t.Fatal("preview used author values")
	}
	w.Books[0].Entries[0].Cover.Fields["bad]key"] = "no"
	if err := w.Validate(); err == nil {
		t.Fatal("accepted unsafe cover key")
	}
}
