package workspace

import (
	_ "embed"
	"errors"
	"fmt"
	"regexp"
	"strings"
)

const SchemaVersion = 1
const MaxBytes = 4 << 20

// Body is canonical only for source-mode books.
// Document is the canonical content of a structured book; generated TeX is derived.
type Book struct {
	ID         string      `json:"id"`
	Title      string      `json:"title"`
	Body       string      `json:"body"`
	TemplateID string      `json:"template_id"`
	Mode       string      `json:"mode,omitempty"`
	Document   *Node       `json:"document,omitempty"`
	References []Reference `json:"references,omitempty"`
}
type Reference struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Author string `json:"author"`
	Year   string `json:"year"`
	URL    string `json:"url"`
}
type Template struct {
	ID     string   `json:"id"`
	Name   string   `json:"name"`
	Setup  string   `json:"setup"`
	Assets []string `json:"assets,omitempty"`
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

func Default() Workspace {
	return Workspace{SchemaVersion: SchemaVersion, Books: []Book{{ID: "welcome", Title: "A new beginning", TemplateID: "simple", Mode: "structured", Document: &Node{Type: "doc", Content: []Node{{Type: "heading", Attrs: &Attributes{Level: 1}, Content: []Node{{Type: "text", Text: "A new beginning"}}}, {Type: "paragraph", Content: []Node{{Type: "text", Text: "Your words belong here. Start writing, and make this book your own."}}}}}}},
		Templates: []Template{{ID: "simple", Name: "Simple book", Setup: "% Shared design, separate from your words.\n\\setuppapersize[A5]\n\\setupbodyfont[11pt]\n\\setupwhitespace[medium]\n"}},
		Skills:    []Skill{{ID: "diagnose", Name: "Diagnose a build", Scope: "General", Instructions: diagnoseSkill}, {ID: "metapost", Name: "MetaPost", Scope: "General", Instructions: metapostSkill}}}
}

// Normalize validates a supported workspace format without rewriting disk data.
func (w *Workspace) Normalize() error {
	if w.SchemaVersion != SchemaVersion {
		return errors.New("unsupported workspace schema version; use a compatible application")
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
		if err := add(b.ID); err != nil {
			return err
		}
		if !templates[b.TemplateID] {
			return errors.New("a book references a missing template")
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
		if err := validateReferences(b.Document, refs); err != nil {
			return err
		}
		switch b.Mode {
		case "source":
			if b.Document != nil {
				return errors.New("source books cannot also contain structured content")
			}
		case "structured":
			if b.Body != "" {
				return errors.New("structured books cannot also contain raw source")
			}
			if b.Document == nil || b.Document.Type != "doc" {
				return errors.New("structured books require a document")
			}
			count := 0
			if err := validateNode(*b.Document, "", 0, &count); err != nil {
				return err
			}
		default:
			return errors.New("unknown book mode")
		}
	}
	return nil
}
func validateNode(n Node, parent string, depth int, count *int) error {
	*count++
	if depth > 64 || *count > 10000 {
		return errors.New("document is too complex")
	}
	inline := parent == "paragraph" || parent == "heading" || parent == "code_block"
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
				text = `{\bf ` + text + `}`
			case "em":
				text = `{\em ` + text + `}`
			case "code":
				text = `{\tt ` + text + `}`
			}
		}
		return text
	case "doc":
		return text
	case "paragraph":
		return text + "\n\n"
	case "heading":
		commands := []string{"chapter", "section", "subsection", "subsubsection", "subject", "subsubject"}
		command := commands[n.Attrs.Level-1]
		return "\\" + command + "{" + text + "}\n\n"
	case "blockquote":
		return "\\startnarrower\n" + text + "\\stopnarrower\n\n"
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
	case "figure":
		return fmt.Sprintf("\\placefigure[here]{%s}{\\externalfigure[%s][width=%.2f\\textwidth]}\n\n", EscapeTeX(n.Attrs.Caption), n.Attrs.AssetID, float64(n.Attrs.Width)/100)
	case "hard_break":
		return "\\crlf\n"
	case "horizontal_rule":
		return "\\blackrule[width=\\textwidth,height=.4pt]\n\n"
	case "code_block":
		return "{\\tt " + strings.ReplaceAll(text, "\n", "\\crlf\n") + "}\n\n"
	}
	return ""
}
func Content(b Book) string {
	if b.Mode == "structured" && b.Document != nil {
		refs := map[string]Reference{}
		for _, r := range b.References {
			refs[r.ID] = r
		}
		return nodeTeX(*b.Document, refs)
	}
	return b.Body
}
func Source(b Book, t Template) string {
	return t.Setup + "\n\\starttext\n" + Content(b) + "\n\\stoptext\n"
}
