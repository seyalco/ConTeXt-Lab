package workspace

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestComponentLocalVersionsAreStoredOnce(t *testing.T) {
	w := multilingualProject()
	d := &w.Templates[0]
	d.FileVariants = map[string][]FileVariant{"cover": {
		{ID: "fa", Tags: []string{"language:fa"}, Source: "% FA"},
		{ID: "print", Tags: []string{"language:fa", "output:print"}, Source: "% FA_PRINT"},
	}}
	p := StandardProject(w.Books[0], *d, "book")
	if p.Err != nil {
		t.Fatal(p.Err)
	}
	for _, name := range []string{"setups/cover.tex", "setups/fa/cover.tex", "setups/fa-print/cover.tex", "setups/fa/direction.tex", "section/en/body.tex", "section/fa/intro.tex", "targets/fa--print.tex"} {
		if _, ok := p.Files[name]; !ok {
			t.Fatal("missing canonical path", name)
		}
	}
	for name := range p.Files {
		if strings.HasPrefix(name, "Variants/") || strings.HasPrefix(name, "Languages/") {
			t.Fatal("legacy root", name)
		}
		if !ValidProjectFile(name) {
			t.Fatal("unsafe generated path", name)
		}
	}
	fa := string(p.Files["targets/fa--print.tex"])
	if !strings.Contains(fa, "input setups/fa-print/cover.tex") || strings.Contains(fa, "input setups/cover.tex") {
		t.Fatal("incorrect one-file selection", fa)
	}
	var metadata struct {
		Version    int
		Components []string
		Targets    []struct{ Path string }
	}
	if err := json.Unmarshal(p.Files["project.json"], &metadata); err != nil || metadata.Version != 2 || len(metadata.Targets) != 6 || len(metadata.Components) != 3 {
		t.Fatal("missing format metadata", err, metadata)
	}
}
func TestSelectedBuildRetainsCatalogAndExactEntryPaths(t *testing.T) {
	w := multilingualProject()
	b := &w.Books[0]
	b.Entries = append(b.Entries, Entry{ID: "alternate", Name: "Another English entry", LanguageID: "en", Sections: []Section{{ID: "body", Title: "Other", Kind: "text", Format: "context", Source: "OTHER_TEXT"}}})
	b.EntryID = "alternate"
	d := &w.Templates[0]
	d.FileVariants = map[string][]FileVariant{"cover": {{ID: "print", Tags: []string{"output:print"}, Source: "INACTIVE_PRINT"}}}
	all := StandardProject(*b, *d, "book")
	selected := SelectedProject(*b, *d, "book")
	if all.Err != nil || selected.Err != nil {
		t.Fatal(all.Err, selected.Err)
	}
	if all.Main != selected.Main || !strings.Contains(selected.Main, "section/en/alternate/body.tex") {
		t.Fatal("selection changed exported paths", all.Main, selected.Main)
	}
	if strings.Contains(string(selected.Files["setups/cover.tex"]), "INACTIVE_PRINT") || strings.Contains(selected.Main, "setups/print/cover.tex") {
		t.Fatal("inactive condition overwrote shared setup")
	}
	if _, ok := selected.Files["section/fa/intro.tex"]; ok {
		t.Fatal("selected build includes another manuscript")
	}
	if strings.Contains(string(selected.Files["project.json"]), "PERSIAN_BODY_ONLY") {
		t.Fatal("selected manifest includes another manuscript")
	}
	d.FileVariants["cover"] = append(d.FileVariants["cover"], FileVariant{ID: "duplicate", Tags: []string{"output:print"}})
	if p := SelectedProject(*b, *d, "book"); p.Err != nil {
		t.Fatal("inactive conflict blocked selected output", p.Err)
	}
	if p := StandardProject(*b, *d, "book"); p.Err == nil {
		t.Fatal("full export accepted a conflict")
	}
}
func TestFolderAliasesAndConditionsAreStableAndSafe(t *testing.T) {
	w := multilingualProject()
	d := w.Templates[0]
	d.TagCategories = []TagCategory{{ID: "edition", Name: "Edition", Tags: []Tag{{ID: "teacher", Name: "Teacher"}, {ID: "en", Name: "Special edition"}}}}
	folders := TagFolders(d)
	if folders["language:fa"] != "fa" || folders["en"] == folders["language:en"] {
		t.Fatal("colliding aliases", folders)
	}
	a := ConditionalPath(d, "setups/cover.tex", []string{"teacher", "output:print", "language:fa"})
	b := ConditionalPath(d, "setups/cover.tex", []string{"language:fa", "teacher", "output:print"})
	if a != "setups/fa-print-teacher/cover.tex" || a != b || !ValidProjectFile(a) {
		t.Fatal(a, b)
	}
	d.TagCategories[0].Tags[0].Name = "Instructor"
	if ConditionalPath(d, "setups/cover.tex", []string{"teacher", "output:print", "language:fa"}) != a {
		t.Fatal("display-name edit changed bindings")
	}
	for _, name := range []string{"setups/../layout.tex", "setups/fa/../../layout.tex", "section/fa/../body.tex", "sources/folders/../x.png", "setups/fa/evil.sh", "targets/../main.tex", `setups\fa\cover.tex`} {
		if ValidProjectFile(name) {
			t.Fatal("unsafe path", name)
		}
	}
}
func TestLegacyCanonicalAssetReferencesRemainPortable(t *testing.T) {
	prose := "A quoted path: Sources/Images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png"
	if canonicalFontPaths(prose) != prose {
		t.Fatal("author prose was rewritten")
	}
	source := `\externalfigure[Sources/Images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png] \definedfont[file:Sources/Fonts/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.ttf] \definedfont[file:Sources/Folders/fa/fonts/cccccccccccccccccccccccccccccccc.ttf]`
	got := canonicalFontPaths(source)
	if strings.Contains(got, "Sources/") || !strings.Contains(got, "sources/images/") || !strings.Contains(got, "sources/fonts/") || !strings.Contains(got, "sources/folders/fa/fonts/") {
		t.Fatal(got)
	}
}
