package workspace

import (
	_ "embed"
	"errors"
	"fmt"
	"regexp"
	"strings"
)

const SchemaVersion = 2
const MaxBytes = 4 << 20

// Body is canonical only for source-mode books.
// Document is the canonical content of a structured book; generated TeX is derived.
type WritingLevel struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}
type Book struct {
	WritingLevels []WritingLevel    `json:"writing_levels,omitempty"`
	Tags          map[string]string `json:"tags,omitempty"`
	ID            string            `json:"id"`
	Title         string            `json:"title"`
	Body          string            `json:"body,omitempty"`
	TemplateID    string            `json:"template_id"`
	Mode          string            `json:"mode,omitempty"`
	Document      *Node             `json:"document,omitempty"`
	References    []Reference       `json:"references,omitempty"`
	Entries       []Entry           `json:"entries"`
	EntryID       string            `json:"entry_id"`
	Images        []string          `json:"images,omitempty"`
	Author        Author            `json:"author"`
	OutputID      string            `json:"output_id"`
}
type Entry struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	LanguageID string    `json:"language_id"`
	Sections   []Section `json:"sections"`
	Cover      Cover     `json:"cover"`
}
type LanguageProfile struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Code       string `json:"code"`
	Direction  string `json:"direction"`
	Typography string `json:"typography"`
}
type Author struct {
	Name         string `json:"name"`
	Organization string `json:"organization"`
	Email        string `json:"email"`
}
type OutputProfile struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	PaperSize string `json:"paper_size"`
	Layout    string `json:"layout"`
	WidthMM   int    `json:"width_mm,omitempty"`
	HeightMM  int    `json:"height_mm,omitempty"`
}
type GeneralComponent struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Action  string `json:"action"`
	Source  string `json:"source"`
	Enabled bool   `json:"enabled"`
}
type Component struct {
	Hidden bool   `json:"hidden,omitempty"`
	ID     string `json:"id"`
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	Source string `json:"source"`
}
type Section struct {
	Level    int    `json:"level,omitempty"`
	ID       string `json:"id"`
	Title    string `json:"title"`
	Kind     string `json:"kind"`
	Format   string `json:"format"`
	Document *Node  `json:"document,omitempty"`
	Source   string `json:"source,omitempty"`
}
type Cover struct {
	Fields   map[string]string `json:"fields,omitempty"`
	Enabled  bool              `json:"enabled"`
	Title    string            `json:"title"`
	Subtitle string            `json:"subtitle"`
	Author   string            `json:"author"`
	Date     string            `json:"date"`
	ImageID  string            `json:"image_id,omitempty"`
}
type SetupFiles struct {
	Layout     string `json:"layout"`
	Typography string `json:"typography"`
	Components string `json:"components"`
	Cover      string `json:"cover"`
	References string `json:"references"`
}
type Reference struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Author string `json:"author"`
	Year   string `json:"year"`
	URL    string `json:"url"`
}
type AssetFolder struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	ParentID   string   `json:"parent_id,omitempty"`
	LanguageID string   `json:"language_id,omitempty"`
	Tags       []string `json:"tags,omitempty"`
}
type DirectionSetups struct {
	LTR string `json:"ltr"`
	RTL string `json:"rtl"`
}
type Template struct {
	DirectionSetups   *DirectionSetups         `json:"direction_setups,omitempty"`
	GeneralComponents []GeneralComponent       `json:"general_components"`
	TagCategories     []TagCategory            `json:"tag_categories,omitempty"`
	FileVariants      map[string][]FileVariant `json:"file_variants,omitempty"`
	Files             []TemplateFile           `json:"files,omitempty"`
	Folders           []AssetFolder            `json:"folders,omitempty"`
	AssetFolders      map[string]string        `json:"asset_folders,omitempty"`
	ID                string                   `json:"id"`
	Name              string                   `json:"name"`
	Setup             string                   `json:"setup,omitempty"`
	Setups            SetupFiles               `json:"setups"`
	Outputs           []OutputProfile          `json:"outputs"`
	Components        []Component              `json:"components,omitempty"`
	Assets            []string                 `json:"assets,omitempty"`
	Images            []string                 `json:"images,omitempty"`
	Workflow          []string                 `json:"workflow"`
	Languages         []LanguageProfile        `json:"languages"`
	AuthorDefaults    Author                   `json:"author_defaults"`
	CoverDefaults     Cover                    `json:"cover_defaults"`
}
type Skill struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Instructions string `json:"instructions"`
	Scope        string `json:"scope"`
}
type Workspace struct {
	SchemaVersion int        `json:"schema_version"`
	Revision      uint64     `json:"revision"`
	Books         []Book     `json:"books"`
	Templates     []Template `json:"templates"`
	Skills        []Skill    `json:"skills"`
}
type Node struct {
	Type    string      `json:"type"`
	Attrs   *Attributes `json:"attrs,omitempty"`
	Content []Node      `json:"content,omitempty"`
	Text    string      `json:"text,omitempty"`
	Marks   []Mark      `json:"marks,omitempty"`
}
type Attributes struct {
	Level       int    `json:"level,omitempty"`
	AssetID     string `json:"asset_id,omitempty"`
	Caption     string `json:"caption,omitempty"`
	Width       int    `json:"width,omitempty"`
	ReferenceID string `json:"reference_id,omitempty"`
	ComponentID string `json:"component_id,omitempty"`
	Label       string `json:"label,omitempty"`
}
type Mark struct {
	Type string `json:"type"`
}

var idPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

func ValidID(id string) bool { return idPattern.MatchString(id) }

//go:embed builtin/diagnose.md
var diagnoseSkill string

//go:embed builtin/metapost.md
var metapostSkill string

//go:embed builtin/standardize.md
var standardizeSkill string

func EmptyDocument() *Node { return &Node{Type: "doc", Content: []Node{{Type: "paragraph"}}} }
func Default() Workspace {
	section := Section{ID: "body", Title: "A new beginning", Kind: "chapter", Format: "structured", Document: &Node{Type: "doc", Content: []Node{{Type: "paragraph", Content: []Node{{Type: "text", Text: "Your words belong here. Start writing, and make this book your own."}}}}}}
	return Workspace{SchemaVersion: SchemaVersion, Books: []Book{{ID: "welcome", Title: "A new beginning", TemplateID: "simple", Entries: []Entry{{ID: "en", Name: "English", LanguageID: "en", Sections: []Section{section}, Cover: Cover{Title: "A new beginning"}}}, EntryID: "en", OutputID: "reading"}}, Templates: []Template{{ID: "simple", Name: "Simple book", Workflow: DefaultWorkflow(), Languages: []LanguageProfile{{ID: "en", Name: "English", Code: "en", Direction: "ltr"}}, Outputs: []OutputProfile{{ID: "reading", Name: "Reading copy", PaperSize: "A5"}, {ID: "print", Name: "Print copy", PaperSize: "A4"}}, Setups: SetupFiles{Layout: "\\setupwhitespace[medium]\n", Typography: "\\setupbodyfont[11pt]\n"}}}, Skills: []Skill{{ID: "standardize", Name: "Standardize a project", Scope: "General", Instructions: standardizeSkill}, {ID: "diagnose", Name: "Diagnose a build", Scope: "General", Instructions: diagnoseSkill}, {ID: "metapost", Name: "MetaPost", Scope: "General", Instructions: metapostSkill}}}
}

// Normalize upgrades only our known v1 preview, never an arbitrary ConTeXt project.
func (w *Workspace) Normalize() error {
	if w.SchemaVersion == 1 {
		for i := range w.Books {
			b := &w.Books[i]
			if len(b.Entries) > 0 {
				return errors.New("ambiguous legacy book data")
			}
			section := Section{ID: "body", Title: "Main text", Kind: "text"}
			if b.Mode == "source" {
				section.Format = "context"
				section.Source = b.Body
				b.Images = regexp.MustCompile(`[a-f0-9]{32}\.(png|jpg)`).FindAllString(b.Body, -1)
				seenImages := map[string]bool{}
				var images []string
				for _, id := range b.Images {
					if !seenImages[id] {
						images = append(images, id)
						seenImages[id] = true
					}
				}
				b.Images = images
			} else if b.Mode == "structured" {
				section.Format = "structured"
				section.Document = b.Document
			} else {
				return errors.New("unknown legacy book mode")
			}
			b.Entries = []Entry{{ID: "main", Name: "Main text", LanguageID: "main", Sections: []Section{section}, Cover: Cover{Title: b.Title}}}
			b.EntryID = "main"
			b.Body = ""
			b.Mode = ""
			b.Document = nil

			b.OutputID = "main"
		}
		for i := range w.Templates {
			t := &w.Templates[i]
			if t.Setups != (SetupFiles{}) {
				return errors.New("ambiguous legacy setup data")
			}
			t.Workflow = DefaultWorkflow()
			t.Languages = []LanguageProfile{{ID: "main", Name: "Main typography"}}
			t.Outputs = []OutputProfile{{ID: "main", Name: "Main layout"}}
			t.Setups.Components = t.Setup
			t.Setup = ""
		}
		w.SchemaVersion = SchemaVersion
	}
	// Keep existing v2 IDs stable: user tag selections, resource references and
	// previous PDFs may refer to them. Only replace known generated labels.
	for i := range w.Books {
		for j := range w.Books[i].Entries {
			e := &w.Books[i].Entries[j]
			if e.ID == "original" && e.Name == "Original text" {
				e.Name = "Main text"
			}
		}
	}
	for i := range w.Templates {
		for j := range w.Templates[i].Languages {
			l := &w.Templates[i].Languages[j]
			if l.ID == "original" && l.Name == "Original typography" {
				l.Name = "Main typography"
			}
		}
		for j := range w.Templates[i].Outputs {
			o := &w.Templates[i].Outputs[j]
			if o.ID == "original" && o.Name == "Original layout" {
				o.Name = "Main layout"
			}
		}
	}
	return w.Validate()
}
func (w Workspace) Validate() error {
	if w.SchemaVersion != SchemaVersion {
		return errors.New("unsupported schema version")
	}
	if len(w.Books) == 0 || len(w.Templates) == 0 || len(w.Skills) == 0 {
		return errors.New("a book, a template, and a skill are required")
	}
	if len(w.Books) > 100 || len(w.Templates) > 100 || len(w.Skills) > 100 {
		return errors.New("too many workspace items")
	}
	seen := map[string]bool{}
	add := func(id string) error {
		if !ValidID(id) || seen[id] {
			return errors.New("invalid or duplicate item ID")
		}
		seen[id] = true
		return nil
	}
	templates := map[string]bool{}
	for _, t := range w.Templates {
		if err := add(t.ID); err != nil {
			return err
		}
		templates[t.ID] = true
		if err := validateWorkflow(t.Workflow); err != nil {
			return err
		}
		if len(t.Languages) < 1 || len(t.Languages) > 20 {
			return errors.New("a template needs between 1 and 20 languages")
		}
		languageIDs := map[string]bool{}
		for _, l := range t.Languages {
			if !ValidID(l.ID) || languageIDs[l.ID] || l.Name == "" || (l.Direction != "" && l.Direction != "ltr" && l.Direction != "rtl") || (l.Code != "" && !languageCode.MatchString(l.Code)) {
				return errors.New("invalid template language")
			}
			languageIDs[l.ID] = true
		}
		if err := validateTags(t); err != nil {
			return err
		}
		if err := validateScopes(t, languageIDs); err != nil {
			return err
		}
		if len(t.AuthorDefaults.Name) > 1000 || len(t.AuthorDefaults.Organization) > 1000 || len(t.AuthorDefaults.Email) > 500 || len(t.CoverDefaults.Title) > 1000 || len(t.CoverDefaults.Subtitle) > 2000 || len(t.CoverDefaults.Author) > 1000 || len(t.CoverDefaults.Date) > 200 {
			return errors.New("template metadata field is too long")
		}
		if err := validateCoverFields(t.CoverDefaults.Fields); err != nil {
			return err
		}
		if t.CoverDefaults.ImageID != "" && !assetPattern.MatchString(t.CoverDefaults.ImageID) {
			return errors.New("invalid default cover image")
		}
		if len(t.Images) > 100 {
			return errors.New("too many template images")
		}
		for _, id := range t.Images {
			if !assetPattern.MatchString(id) {
				return errors.New("invalid template image")
			}
		}

		if t.Setup != "" {
			return errors.New("use named setup files in a standard template")
		}
		if len(t.Outputs) < 1 || len(t.Outputs) > 20 {
			return errors.New("a template needs between 1 and 20 output profiles")
		}
		outputs := map[string]bool{}
		for _, o := range t.Outputs {
			if !ValidID(o.ID) || outputs[o.ID] {
				return errors.New("invalid or duplicate output ID")
			}
			outputs[o.ID] = true
			if o.PaperSize == "custom" && (o.WidthMM < 20 || o.WidthMM > 2000 || o.HeightMM < 20 || o.HeightMM > 2000) {
				return errors.New("custom page dimensions must be between 20 and 2000 mm")
			}
			if o.PaperSize != "" && o.PaperSize != "A4" && o.PaperSize != "A5" && o.PaperSize != "letter" && o.PaperSize != "custom" {
				return errors.New("unsupported paper size")
			}
		}
		componentIDs := map[string]bool{}
		if err := validateGeneralComponents(t.GeneralComponents); err != nil {
			return err
		}
		if len(t.Components) > 200 {
			return errors.New("too many template components")
		}
		for _, c := range t.Components {
			if !ValidID(c.ID) || componentIDs[c.ID] || strings.TrimSpace(c.Name) == "" || len(c.Name) > 200 || len(c.Source) > 256*1024 || (c.Kind != "symbol" && c.Kind != "formula" && c.Kind != "metapost" && c.Kind != "command" && c.Kind != "text") {
				return errors.New("invalid template component")
			}
			componentIDs[c.ID] = true
		}

		if len(t.Assets) > 20 {
			return errors.New("a template can attach up to 20 fonts")
		}
		attached := map[string]bool{}
		for _, id := range t.Assets {
			if !fontAssetPattern.MatchString(id) || attached[id] {
				return errors.New("invalid or duplicate template font")
			}
			attached[id] = true
		}
	}
	for _, s := range w.Skills {
		if err := add(s.ID); err != nil {
			return err
		}
	}
	for _, b := range w.Books {
		for _, design := range w.Templates {
			if design.ID == b.TemplateID {
				if err := ValidateTagSelection(b, design); err != nil {
					return err
				}
			}
		}
		if err := add(b.ID); err != nil {
			return err
		}
		if !templates[b.TemplateID] {
			return errors.New("a book references a missing template")
		}
		var selected Template
		for _, t := range w.Templates {
			if t.ID == b.TemplateID {
				selected = t
			}
		}
		foundOutput := false
		for _, o := range selected.Outputs {
			if o.ID == b.OutputID {
				foundOutput = true
			}
		}
		if !foundOutput {
			return errors.New("book references a missing output profile")
		}
		if len(b.Author.Name) > 1000 || len(b.Author.Organization) > 1000 || len(b.Author.Email) > 500 {
			return errors.New("author field is too long")
		}
		componentIDs := map[string]bool{}
		for _, c := range selected.Components {
			componentIDs[c.ID] = true
		}
		refs := map[string]bool{}
		if len(b.References) > 500 {
			return errors.New("too many book references")
		}
		for _, r := range b.References {
			if !ValidID(r.ID) || refs[r.ID] || strings.TrimSpace(r.Title) == "" {
				return errors.New("references require a unique ID and a title")
			}
			refs[r.ID] = true
		}
		if b.Mode != "" || b.Document != nil || b.Body != "" {
			return errors.New("standard books store content in sections")
		}
		if len(b.Entries) < 1 || len(b.Entries) > 20 {
			return errors.New("a book needs between 1 and 20 language entries")
		}
		imageIDs := map[string]bool{}
		if len(b.Images) > 100 {
			return errors.New("too many declared images")
		}
		for _, id := range b.Images {
			if !assetPattern.MatchString(id) || imageIDs[id] {
				return errors.New("invalid or duplicate declared image")
			}
			imageIDs[id] = true
		}
		if err := validateWritingLevels(b); err != nil {
			return err
		}
		entryIDs, entryLanguages := map[string]bool{}, map[string]bool{}
		selectedEntry := false
		for _, entry := range b.Entries {
			found := false
			for _, l := range selected.Languages {
				if l.ID == entry.LanguageID {
					found = true
				}
			}
			if !ValidID(entry.ID) || entryIDs[entry.ID] || !found || entryLanguages[entry.LanguageID] {
				return errors.New("invalid, duplicate, or unbound language entry")
			}
			entryIDs[entry.ID] = true
			entryLanguages[entry.LanguageID] = true
			if entry.ID == b.EntryID {
				selectedEntry = true
			}
			if err := validateCoverFields(entry.Cover.Fields); err != nil {
				return err
			}
			if entry.Cover.ImageID != "" && !assetPattern.MatchString(entry.Cover.ImageID) {
				return errors.New("invalid cover image")
			}
			if len(entry.Cover.Title) > 1000 || len(entry.Cover.Subtitle) > 2000 || len(entry.Cover.Author) > 1000 || len(entry.Cover.Date) > 200 {
				return errors.New("cover field is too long")
			}
			if len(entry.Sections) < 1 || len(entry.Sections) > 200 {
				return errors.New("an entry needs between 1 and 200 pages")
			}
			sections := map[string]bool{}
			previousDepth := 0
			for _, section := range entry.Sections {
				depth := section.Level
				if depth == 0 {
					depth = 1
					if section.Kind == "section" {
						depth = 2
					}
					if section.Kind == "subsection" {
						depth = 3
					}
					if depth > previousDepth+1 {
						depth = previousDepth + 1
					}
					if depth > writingLevelCount(b) {
						depth = writingLevelCount(b)
					}
				}
				if depth < 1 || depth > writingLevelCount(b) || depth > previousDepth+1 {
					return errors.New("invalid page navigation level or missing parent")
				}
				previousDepth = depth
				if !ValidID(section.ID) || section.ID == "cover" || sections[section.ID] {
					return errors.New("invalid or duplicate section ID")
				}
				sections[section.ID] = true
				if section.Kind != "chapter" && section.Kind != "section" && section.Kind != "subsection" && section.Kind != "text" {
					return errors.New("invalid section kind")
				}
				if len(section.Title) > 1000 {
					return errors.New("section title is too long")
				}
				switch section.Format {
				case "structured":
					if section.Source != "" || section.Document == nil || section.Document.Type != "doc" {
						return errors.New("structured sections require only a document tree")
					}
					count := 0
					if err := validateNode(*section.Document, "", 0, &count); err != nil {
						return err
					}
					if err := validateComponentKinds(section.Document, selected.Components); err != nil {
						return err
					}
					if err := validateComponents(section.Document, componentIDs); err != nil {
						return err
					}
					if err := validateReferences(section.Document, refs); err != nil {
						return err
					}
				case "context":
					if section.Document != nil {
						return errors.New("ConTeXt sections cannot also contain a document tree")
					}
				default:
					return errors.New("unknown section format")
				}
			}
		}
		if !selectedEntry {
			return errors.New("book references a missing language entry")
		}

	}
	return nil
}
func validateNode(n Node, parent string, depth int, count *int) error {
	*count++
	if depth > 64 || *count > 10000 {
		return errors.New("document is too complex")
	}
	inline := parent == "paragraph" || parent == "heading" || parent == "code_block" || parent == "component_text"
	switch n.Type {
	case "doc":
		if parent != "" || len(n.Content) == 0 {
			return errors.New("invalid document root")
		}
	case "text":
		if !inline || n.Text == "" || len(n.Content) > 0 {
			return errors.New("invalid text node")
		}
	case "citation":
		if !inline || parent == "code_block" || n.Attrs == nil || !ValidID(n.Attrs.ReferenceID) || len(n.Content) > 0 {
			return errors.New("invalid citation")
		}
	case "component", "component_text":
		if (parent != "doc" && parent != "blockquote") || n.Attrs == nil || !ValidID(n.Attrs.ComponentID) || (n.Type == "component" && len(n.Content) > 0) || len(n.Attrs.Label) > 200 {
			return errors.New("invalid component node")
		}
	case "figure":
		if (parent != "doc" && parent != "blockquote") || n.Attrs == nil || !assetPattern.MatchString(n.Attrs.AssetID) || n.Attrs.Width < 10 || n.Attrs.Width > 100 || len(n.Content) > 0 || len(n.Attrs.Caption) > 2000 {
			return errors.New("invalid figure")
		}
	case "hard_break":
		if !inline || len(n.Content) > 0 {
			return errors.New("invalid line break")
		}
	case "paragraph", "heading", "blockquote", "code_block", "horizontal_rule":
		if parent != "doc" && parent != "blockquote" {
			return errors.New("invalid block nesting")
		}
		if n.Type == "heading" && (n.Attrs == nil || n.Attrs.Level < 1 || n.Attrs.Level > 6) {
			return errors.New("invalid heading level")
		}
		if n.Type == "horizontal_rule" && len(n.Content) > 0 {
			return errors.New("invalid horizontal rule")
		}
		if n.Type == "blockquote" && len(n.Content) == 0 {
			return errors.New("empty blockquote")
		}
	default:
		return fmt.Errorf("unsupported document node %q", n.Type)
	}
	if n.Type != "text" && n.Text != "" {
		return errors.New("text must be a text node")
	}
	if len(n.Marks) > 0 && n.Type != "text" {
		return errors.New("marks require text")
	}
	for _, m := range n.Marks {
		if m.Type != "strong" && m.Type != "em" && m.Type != "code" {
			return errors.New("unsupported text mark")
		}
	}
	for _, c := range n.Content {
		if err := validateNode(c, n.Type, depth+1, count); err != nil {
			return err
		}
	}
	return nil
}

var fontAssetPattern = regexp.MustCompile(`^[a-f0-9]{32}\.(ttf|otf)$`)
var assetPattern = regexp.MustCompile(`^[a-f0-9]{32}\.(png|jpg)$`)

func validateReferences(node *Node, refs map[string]bool) error {
	if node == nil {
		return nil
	}
	if node.Type == "citation" && (node.Attrs == nil || !refs[node.Attrs.ReferenceID]) {
		return errors.New("a citation references a missing source")
	}
	for _, child := range node.Content {
		if err := validateReferences(&child, refs); err != nil {
			return err
		}
	}
	return nil
}
func FigureIDs(n *Node) []string {
	if n == nil {
		return nil
	}
	var ids []string
	if n.Type == "figure" && n.Attrs != nil {
		ids = append(ids, n.Attrs.AssetID)
	}
	for _, c := range n.Content {
		ids = append(ids, FigureIDs(&c)...)
	}
	return ids
}

var texEscaper = strings.NewReplacer("\\", `\letterbackslash{}`, "{", `\letterleftbrace{}`, "}", `\letterrightbrace{}`, "%", `\letterpercent{}`, "#", `\letterhash{}`, "_", `\letterunderscore{}`, "$", `\letterdollar{}`, "&", `\letterampersand{}`, "^", `\letterhat{}`, "~", `\lettertilde{}`)

func EscapeTeX(s string) string { return texEscaper.Replace(s) }
func nodeTeX(n Node, refs map[string]Reference) string {
	var content strings.Builder
	for _, child := range n.Content {
		content.WriteString(nodeTeX(child, refs))
	}
	text := content.String()
	switch n.Type {
	case "text":
		text = EscapeTeX(n.Text)
		for _, m := range n.Marks {
			switch m.Type {
			case "strong":
				text = `\LabBold{` + text + `}`
			case "em":
				text = `\LabItalic{` + text + `}`
			case "code":
				text = `\LabCode{` + text + `}`
			}
		}
		return text
	case "doc":
		return text
	case "paragraph":
		return "\\LabParagraph{" + text + "}\n\n"
	case "heading":
		commands := []string{"chapter", "section", "subsection", "subsubsection", "subject", "subsubject"}
		command := commands[n.Attrs.Level-1]
		if n.Attrs.Level <= 3 {
			command = []string{"LabChapter", "LabSection", "LabSubsection"}[n.Attrs.Level-1]
		}
		return "\\" + command + "{" + text + "}\n\n"
	case "blockquote":
		return "\\LabQuote{" + text + "}\n\n"
	case "citation":
		r := refs[n.Attrs.ReferenceID]
		text := r.Author
		if r.Year != "" {
			text += " (" + r.Year + ")"
		}
		if text != "" {
			text += ". "
		}
		text += r.Title
		if r.URL != "" {
			text += ". " + r.URL
		}
		return "\\footnote{" + EscapeTeX(text) + "}"
	case "component_text":
		return "\\getvalue{lab:component:" + n.Attrs.ComponentID + "}{" + text + "}\n\n"
	case "component":
		return "\\getvalue{lab:component:" + n.Attrs.ComponentID + "}\n\n"
	case "figure":
		return fmt.Sprintf("\\placefigure[here]{%s}{\\externalfigure[sources/images/%s][width=%.2f\\textwidth]}\n\n", EscapeTeX(n.Attrs.Caption), n.Attrs.AssetID, float64(n.Attrs.Width)/100)
	case "hard_break":
		return "\\crlf\n"
	case "horizontal_rule":
		return "\\blackrule[width=\\textwidth,height=.4pt]\n\n"
	case "code_block":
		return "{\\tt " + strings.ReplaceAll(text, "\n", "\\crlf\n") + "}\n\n"
	}
	return ""
}
func SectionContent(section Section, refs []Reference) string {
	var content string
	if section.Format == "context" {
		content = section.Source
	} else {
		byID := map[string]Reference{}
		for _, r := range refs {
			byID[r.ID] = r
		}
		content = nodeTeX(*section.Document, byID)
	}
	if section.Kind == "chapter" || section.Kind == "section" || section.Kind == "subsection" {
		command := "LabChapter"
		if section.Kind == "section" {
			command = "LabSection"
		}
		if section.Kind == "subsection" {
			command = "LabSubsection"
		}
		content = "\\" + command + "{" + EscapeTeX(section.Title) + "}\n\n" + content
	}
	return content
}
func FindEntry(b Book, id string) (Entry, bool) {
	for _, entry := range b.Entries {
		if entry.ID == id {
			return entry, true
		}
	}
	return Entry{}, false
}
func Content(b Book) string {
	entry, _ := FindEntry(b, b.EntryID)
	var out strings.Builder
	for _, s := range entry.Sections {
		out.WriteString(SectionContent(s, b.References))
		out.WriteString("\n")
	}
	return out.String()
}
func BookFigureIDs(b Book) []string {
	var ids []string
	for _, entry := range b.Entries {
		for _, s := range entry.Sections {
			ids = append(ids, FigureIDs(s.Document)...)
		}
		if entry.Cover.ImageID != "" {
			ids = append(ids, entry.Cover.ImageID)
		}
	}
	return ids
}
func Source(b Book, t Template) string { return StandardProject(b, t, "book").Main }

var languageCode = regexp.MustCompile(`^[a-zA-Z-]{2,32}$`)
var WorkflowSteps = map[string]bool{"author": true, "cover": true, "references": true, "media": true, "fonts": true, "layout": true, "languages": true, "symbols": true, "formulas": true, "metapost": true, "components": true}

func DefaultWorkflow() []string {
	return []string{"languages", "layout", "fonts", "cover", "components"}
}
func validateWorkflow(steps []string) error {
	if len(steps) > len(WorkflowSteps) {
		return errors.New("too many template steps")
	}
	seen := map[string]bool{}
	for _, step := range steps {
		if !WorkflowSteps[step] || seen[step] {
			return errors.New("invalid or duplicate template step")
		}
		seen[step] = true
	}
	return nil
}
func validateComponents(n *Node, ids map[string]bool) error {
	if n == nil {
		return nil
	}
	if (n.Type == "component" || n.Type == "component_text") && (n.Attrs == nil || !ids[n.Attrs.ComponentID]) {
		return errors.New("document references a missing template component")
	}
	for _, child := range n.Content {
		if err := validateComponents(&child, ids); err != nil {
			return err
		}
	}
	return nil
}

// Custom cover values are author text; only template setup may contain TeX.
func validateCoverFields(fields map[string]string) error {
	if len(fields) > 32 {
		return errors.New("at most 32 custom cover fields are supported")
	}
	for key, value := range fields {
		if !ValidID(key) {
			return errors.New("cover field keys must be filesystem-safe identifiers")
		}
		if len(value) > 4096 {
			return errors.New("custom cover field is too long")
		}
	}
	return nil
}
