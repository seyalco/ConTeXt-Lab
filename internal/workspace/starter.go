package workspace

// Starter is copied only into new projects. Opening an existing workspace never
// replaces the user's books or designs with new examples.
func Starter() Workspace {
	w := Default()
	b, t := &w.Books[0], &w.Templates[0]
	b.Title = "Start — my first book"
	t.Name = "Start — my first template"
	b.Author.Name = "Your name"
	b.Entries[0].Cover = Cover{Enabled: true, Title: "My first book", Subtitle: "Made with ConTeXt Lab", Author: "Your name"}
	paragraph := func(text string) Node { return Node{Type: "paragraph", Content: []Node{{Type: "text", Text: text}}} }
	b.Entries[0].Sections[0].Document = &Node{Type: "doc", Content: []Node{
		paragraph("This is a complete starting project. Replace this paragraph with your own words, then build your first PDF."),
		paragraph("Writing holds the content. Template controls page sizes, typography and cover design. Assets holds your images and fonts. You can change each independently."),
	}}
	b.Entries[0].Sections = append(b.Entries[0].Sections, Section{ID: "try-tags", Title: "One template, different editions", Kind: "chapter", Format: "structured", Document: &Node{Type: "doc", Content: []Node{
		paragraph("Choose Theme: Warm in Compile tags to use warm-colored headings. Choose Shared / no tag to return to the neutral design. Both versions use the same writing."),
		paragraph("Open Template, then Fonts. Select Warm in Files & tag folders and edit its source. The shared version stays available. Build again to see your change."),
	}}})
	t.Setups.Typography = "\\setupbodyfont[modern,11pt]\n\\setuphead[chapter,section][style=\\bfb]\n"
	t.TagCategories = []TagCategory{{ID: "theme", Name: "Theme", Tags: []Tag{{ID: "warm", Name: "Warm"}}}}
	t.FileVariants = map[string][]FileVariant{"typography": {{ID: "warm-type", Tags: []string{"warm"}, Source: t.Setups.Typography + "\\definecolor[StartAccent][h=996633]\n\\setuphead[chapter,section][color=StartAccent]\n"}}}
	return w
}
