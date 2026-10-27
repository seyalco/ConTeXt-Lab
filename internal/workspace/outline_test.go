package workspace

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestWritingOutlineRoundTripAndExportOrder(t *testing.T) {
	w := Default()
	b := &w.Books[0]
	b.WritingLevels = []WritingLevel{{ID: "part", Name: "Part"}, {ID: "topic", Name: "Topic"}, {ID: "detail", Name: "Detail"}, {ID: "note", Name: "Note"}}
	base := b.Entries[0].Sections[0]
	var pages []Section
	for i, level := range []int{1, 2, 3, 4, 2, 1} {
		p := base
		p.ID = []string{"a", "b", "c", "d", "e", "f"}[i]
		p.Title = p.ID
		p.Level = level
		if level == 3 {
			p.Kind = "subsection"
		}
		pages = append(pages, p)
	}
	b.Entries[0].Sections = pages
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	data, _ := json.Marshal(w)
	decoded, err := Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	if decoded.Books[0].WritingLevels[2].Name != "Detail" || decoded.Books[0].Entries[0].Sections[3].Level != 4 {
		t.Fatal("outline not persisted")
	}
	p := StandardProject(*b, w.Templates[0], "book")
	if p.Err != nil {
		t.Fatal(p.Err)
	}
	last := -1
	for _, page := range pages {
		i := strings.Index(p.Main, "/Sections/"+page.ID+".tex")
		if i <= last {
			t.Fatal("outline changed reading order", p.Main)
		}
		last = i
	}
	if !strings.Contains(string(p.Files["Languages/en/Sections/c.tex"]), `\LabSubsection{c}`) {
		t.Fatal("subsection heading missing")
	}
	if !strings.Contains(string(p.Files["project.json"]), `"writing_levels"`) {
		t.Fatal("outline configuration missing from manifest")
	}
	// Navigation renaming does not change rendered content or filenames.
	b.WritingLevels[0].Name = "Volume"
	next := StandardProject(*b, w.Templates[0], "book")
	if next.Main != p.Main || string(next.Files["Languages/en/Sections/a.tex"]) != string(p.Files["Languages/en/Sections/a.tex"]) {
		t.Fatal("navigation name changed output")
	}
}
func TestWritingOutlineValidationAndLegacyPages(t *testing.T) {
	w := Default()
	w.Books[0].Entries[0].Sections[0].Kind = "section"
	if err := w.Validate(); err != nil {
		t.Fatal("legacy unparented page rejected", err)
	}
	w.Books[0].Entries[0].Sections[0].Level = 2
	if w.Validate() == nil {
		t.Fatal("missing parent accepted")
	}
	w.Books[0].Entries[0].Sections[0].Level = 1
	for _, levels := range [][]WritingLevel{
		{{ID: "a", Name: ""}}, {{ID: "a", Name: "A"}, {ID: "a", Name: "B"}}, {{ID: "a", Name: strings.Repeat("ع", 101)}},
	} {
		w.Books[0].WritingLevels = levels
		if w.Validate() == nil {
			t.Fatal("invalid levels accepted")
		}
	}
	w.Books[0].WritingLevels = make([]WritingLevel, 9)
	for i := range w.Books[0].WritingLevels {
		w.Books[0].WritingLevels[i] = WritingLevel{ID: string(rune('a' + i)), Name: "Level"}
	}
	if w.Validate() == nil {
		t.Fatal("ninth level accepted")
	}
	w.Books[0].WritingLevels = nil
	w.Books[0].Entries[0].Sections[0].Level = -1
	if w.Validate() == nil {
		t.Fatal("negative depth accepted")
	}
}
