package workspace

import (
	"strings"
	"testing"
)

func TestStarterVariantsAndIsolation(t *testing.T) {
	w := Starter()
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	for _, output := range []string{"reading", "print"} {
		for _, warm := range []bool{false, true} {
			b := w.Books[0]
			b.OutputID = output
			if warm {
				b.Tags = map[string]string{"theme": "warm"}
			}
			p := SelectedProject(b, w.Templates[0], "book")
			if p.Err != nil {
				t.Fatal(p.Err)
			}
			if strings.Contains(p.Main, "setups/warm/typography.tex") != warm {
				t.Fatal("wrong theme selection", p.Main)
			}
			if !strings.Contains(p.Main, "section/en/try-tags.tex") {
				t.Fatal("missing starter chapter")
			}
		}
	}
	w.Books[0].Entries[0].Sections[0].Title = "Changed"
	w.Templates[0].TagCategories[0].Tags[0].Name = "Changed"
	fresh := Starter()
	if fresh.Books[0].Entries[0].Sections[0].Title == "Changed" || fresh.Templates[0].TagCategories[0].Tags[0].Name == "Changed" {
		t.Fatal("starter copies share mutable state")
	}
}
