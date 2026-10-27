package workspace

import (
	"strings"
	"testing"
)

func TestConditionalVersionsSelectOneFileAndSpecificCombinations(t *testing.T) {
	w := multilingualProject()
	b := &w.Books[0]
	design := &w.Templates[0]
	design.TagCategories = []TagCategory{{ID: "edition", Name: "Edition", Tags: []Tag{{ID: "teacher", Name: "Teacher"}, {ID: "student", Name: "Student"}}}}
	b.Tags = map[string]string{"edition": "teacher"}
	b.EntryID = "fa"
	design.Setups.Cover = "% COMMON_COVER"
	design.FileVariants = map[string][]FileVariant{
		"direction": {{ID: "fa", Tags: []string{"language:fa"}, Source: "% FA_DIRECTION"}, {ID: "en", Tags: []string{"language:en"}, Source: "% EN_DIRECTION"}},
		"cover":     {{ID: "fa", Tags: []string{"language:fa"}, Source: "% FA_COVER"}, {ID: "reading", Tags: []string{"output:reading"}, Source: "% READING_COVER"}, {ID: "combined", Tags: []string{"language:fa", "output:reading"}, Source: "% SPECIFIC_COVER"}},
	}
	design.Files = []TemplateFile{{ID: "audience", Name: "Audience", Stage: "cover", Source: "% SHARED_AUDIENCE", Variants: []FileVariant{{ID: "teacher", Tags: []string{"teacher"}, Source: "% TEACHER_ONLY"}}}}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	p := StandardProject(*b, *design, "book")
	if p.Err != nil {
		t.Fatal(p.Err)
	}
	for name := range p.Files {
		if !ValidProjectFile(name) {
			t.Fatal("invalid generated path", name)
		}
	}
	fa := string(p.Files["Variants/fa/reading/main.tex"])
	if !strings.Contains(fa, "Variants/fa/reading/Setups/variant-direction.tex") || strings.Contains(fa, "input Setups/cover.tex") || strings.Contains(fa, "input Setups/files/audience.tex") {
		t.Fatal("shared and selected versions mixed", fa)
	}
	if !strings.Contains(string(p.Files["Variants/fa/reading/Setups/variant-cover.tex"]), "SPECIFIC_COVER") || strings.Contains(string(p.Files["Variants/fa/reading/Setups/variant-cover.tex"]), "COMMON_COVER") {
		t.Fatal("wrong specificity or shared leak")
	}
	if !strings.Contains(string(p.Files["Variants/en/pocket/main.tex"]), "input Setups/cover.tex") {
		t.Fatal("shared fallback was not used")
	}
	if !strings.Contains(string(p.Files["Variants/fa/reading/Setups/files/audience.tex"]), "TEACHER_ONLY") {
		t.Fatal("custom category ignored")
	}
	design.FileVariants["cover"] = design.FileVariants["cover"][:2]
	if p := StandardProject(*b, *design, "book"); p.Err == nil || !strings.Contains(p.Err.Error(), "equally specific") {
		t.Fatal("ambiguous conditions were accepted")
	}
}
func TestVersionFallbackEmptyAndValidation(t *testing.T) {
	active := map[string]bool{"fa": true, "print": true}
	source, matched, err := ResolveVersion("shared", []FileVariant{{ID: "empty", Tags: []string{"fa"}, Source: ""}}, active)
	if err != nil || !matched || source != "" {
		t.Fatal("empty explicit override fell back")
	}
	source, matched, err = ResolveVersion("shared", []FileVariant{{ID: "inactive", Tags: []string{"en"}, Source: "en"}}, active)
	if err != nil || matched || source != "shared" {
		t.Fatal("inactive version leaked")
	}
	w := Default()
	w.Templates[0].FileVariants = map[string][]FileVariant{"cover": {{ID: "bad", Tags: []string{"missing"}}}}
	if w.Validate() == nil {
		t.Fatal("unknown condition accepted")
	}
	w.Templates[0].FileVariants["cover"][0].Tags = []string{"output:reading", "output:print"}
	if w.Validate() == nil {
		t.Fatal("contradictory category accepted")
	}
}
func TestOrganizedFoldersRemapReferencesAndFollowConditions(t *testing.T) {
	w := multilingualProject()
	d := &w.Templates[0]
	b := w.Books[0]
	image := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png"
	d.Folders = []AssetFolder{{ID: "fa", Name: "fa", Tags: []string{"language:fa"}}, {ID: "figures", Name: "figures", ParentID: "fa"}, {ID: "print", Name: "print", Tags: []string{"output:print"}}}
	d.AssetFolders = map[string]string{image: "figures"}
	if err := w.Validate(); err != nil {
		t.Fatal(err)
	}
	p := StandardProject(b, *d, "book")
	if p.Err != nil {
		t.Fatal(p.Err)
	}
	fa := string(p.Files["Variants/fa/reading/Setups/resources.tex"])
	en := string(p.Files["Variants/en/reading/Setups/resources.tex"])
	if !strings.Contains(fa, "Sources/Folders/fa/figures") || strings.Contains(en, "Sources/Folders/fa") || strings.Contains(fa, "Sources/Folders/print") {
		t.Fatal("folder conditions ignored", fa, en)
	}
	old := "Sources/Images/" + image
	p.Files[old] = []byte("image")
	p.Files["Setups/components.tex"] = []byte(`\externalfigure[` + old + `]`)
	p = OrganizeResources(p, *d)
	next := "Sources/Folders/fa/figures/" + image
	if _, ok := p.Files[old]; ok {
		t.Fatal("resource was duplicated")
	}
	if string(p.Files[next]) != "image" || !strings.Contains(string(p.Files["Setups/components.tex"]), next) {
		t.Fatal("resource move broke references")
	}
	for path := range p.Files {
		if !ValidProjectFile(path) {
			t.Fatal("unsafe output", path)
		}
	}
	d.Folders[1].Tags = []string{"language:en"}
	if w.Validate() == nil {
		t.Fatal("contradictory parent scope accepted")
	}
	d.Folders[1].Tags = nil
	d.Folders[0].ParentID = "figures"
	if w.Validate() == nil {
		t.Fatal("cycle accepted")
	}
	for _, path := range []string{"Sources/Folders/../a.png", "Setups/files/../../evil.tex", "Variants/en/print/Setups/files/../x.tex"} {
		if ValidProjectFile(path) {
			t.Fatal("traversal accepted", path)
		}
	}
}
