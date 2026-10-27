package workspace

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestTemplateComponentsSeparateAuthorTextFromDefinitions(t *testing.T) {
	w := Default()
	design := &w.Templates[0]
	design.GeneralComponents = []GeneralComponent{{ID: "strong", Name: "Emphasis", Action: "bold", Source: `\framed{#1}`, Enabled: true}, {ID: "chapter", Name: "Part", Action: "chapter", Source: `\subject{#1}`, Enabled: false}}
	design.Components = []Component{{ID: "note", Name: "Note", Kind: "text", Source: `\startframedtext #1\stopframedtext`}, {ID: "stamp", Name: "Stamp", Kind: "command", Source: `\framed{Approved}`}}
	w.Books[0].Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{{Type: "paragraph", Content: []Node{{Type: "text", Text: "A 50% phrase", Marks: []Mark{{Type: "strong"}}}}}, {Type: "component_text", Attrs: &Attributes{ComponentID: "note", Label: "Note"}, Content: []Node{{Type: "text", Text: "Safe & editable", Marks: []Mark{{Type: "em"}}}}}, {Type: "component", Attrs: &Attributes{ComponentID: "stamp", Label: "Stamp"}}}}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	p := StandardProject(w.Books[0], *design, "book")
	if p.Err != nil {
		t.Fatal(p.Err)
	}
	body := string(p.Files["Languages/en/Sections/body.tex"])
	for _, text := range []string{`\LabChapter{`, `\LabBold{A 50\letterpercent{} phrase}`, `\getvalue{lab:component:note}{\LabItalic{Safe \letterampersand{} editable}}`, `\getvalue{lab:component:stamp}`} {
		if !strings.Contains(body, text) {
			t.Fatal("missing template binding", text, body)
		}
	}
	if !strings.Contains(string(p.Files["Setups/general.tex"]), `\subject{#1}`) || !strings.Contains(string(p.Files["Setups/text-components.tex"]), `#1{\startframedtext #1\stopframedtext}`) {
		t.Fatal("missing runtime definitions")
	}
	if strings.Contains(body, "framed") || strings.Contains(body, "subject") {
		t.Fatal("definition copied into author content")
	}
	design.GeneralComponents[0].Source = `\underbar{#1}`
	updated := StandardProject(w.Books[0], *design, "book")
	if string(updated.Files["Languages/en/Sections/body.tex"]) != body || !strings.Contains(string(updated.Files["Setups/general.tex"]), `\underbar{#1}`) {
		t.Fatal("template edit did not preserve symbolic author content")
	}
	for path := range p.Files {
		if !ValidProjectFile(path) {
			t.Fatal("invalid generated file", path)
		}
	}
}
func TestGeneralComponentValidationAndExplicitEmptyConfiguration(t *testing.T) {
	w := Default()
	w.Templates[0].GeneralComponents = []GeneralComponent{}
	data, _ := json.Marshal(w)
	decoded, err := Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	if decoded.Templates[0].GeneralComponents == nil {
		t.Fatal("explicit empty controls became legacy defaults")
	}
	w.Templates[0].GeneralComponents = []GeneralComponent{{ID: "one", Name: "Bold", Action: "bold"}, {ID: "two", Name: "Other bold", Action: "bold"}}
	if w.Validate() == nil {
		t.Fatal("duplicate semantic action accepted")
	}
	w.Templates[0].GeneralComponents = []GeneralComponent{{ID: "one", Name: "Run", Action: "execute-shell"}}
	if w.Validate() == nil {
		t.Fatal("unknown general action accepted")
	}
	w.Templates[0].GeneralComponents = nil
	w.Templates[0].Components = []Component{{ID: "text", Name: "Text", Kind: "text", Source: "#1"}}
	w.Books[0].Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{{Type: "component", Attrs: &Attributes{ComponentID: "text"}}}}
	if w.Validate() == nil {
		t.Fatal("editable component accepted as atomic command")
	}
}
