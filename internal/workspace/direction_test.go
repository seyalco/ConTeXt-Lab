package workspace

import (
	"strings"
	"testing"
)

func TestSharedDirectionBindings(t *testing.T) {
	w := Default()
	b, tpl := w.Books[0], w.Templates[0]
	for _, direction := range []string{"", "ltr", "rtl"} {
		tpl.Languages[0].Direction = direction
		p := SelectedProject(b, tpl, "book")
		if p.Err != nil {
			t.Fatal(p.Err)
		}
		setup := string(p.Files["setups/en/direction.tex"])
		for _, d := range []string{"LTR", "RTL"} {
			if !ValidProjectFile("setups/" + d + ".tex") {
				t.Fatal("invalid direction file")
			}
			if strings.Contains(setup, "input setups/"+d+".tex") != (strings.ToUpper(direction) == d) {
				t.Fatal("incorrect binding", setup)
			}
		}
	}
	tpl.DirectionSetups = &DirectionSetups{LTR: "% shared custom source\n", RTL: ""}
	p := SelectedProject(b, tpl, "book")
	if string(p.Files["setups/LTR.tex"]) != "% shared custom source\n" || len(p.Files["setups/RTL.tex"]) != 0 {
		t.Fatal("custom or empty source lost")
	}
}
