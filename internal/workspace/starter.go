package workspace

// Starter is copied into new projects; existing user documents are never replaced.
func Starter() Workspace {
	w := Default()
	b, t := &w.Books[0], &w.Templates[0]
	b.Title = "Welcome to ConTeXt Lab"
	t.Name = "Welcome — a living template"
	b.Author.Name = "ConTeXt Lab"
	b.Entries[0].Cover = Cover{Enabled: true, Title: "Ideas into pages", Subtitle: "A living template for curious minds", Author: "ConTeXt Lab", Date: "WELCOME / 01"}
	t.CoverDefaults = b.Entries[0].Cover
	t.Workflow = append(DefaultWorkflow(), "formulas", "metapost")
	t.Setups.Layout = `\setuplayout[topspace=16mm,backspace=16mm,width=middle,height=middle,header=7mm,footer=8mm]
\setupwhitespace[medium]
\setupindenting[no]
\setuppagenumbering[location={footer,right}]
\setupheadertexts[ConTeXt Lab][A living template]
\setupheader[style=\tfx,color=LabMuted]
\setupfooter[style=\tfx,color=LabMuted]
`
	t.Setups.Typography = `\setupbodyfont[modern,10pt]
\definecolor[LabInk][h=18334A]
\definecolor[LabAccent][h=237E92]
\definecolor[LabMuted][h=607580]
\definecolor[LabPaper][h=EFF5F5]
\setupcolors[textcolor=LabInk]
\setuphead[chapter][style=\bfc,color=LabAccent,number=no,before={\blank[big]},after={\blank[big]}]
\setuphead[section][style=\bfa,color=LabInk,number=no]
\setupinteraction[state=start,color=LabAccent]
`
	t.Setups.Cover = `\unexpanded\def\LabCover#1#2#3#4#5{%
\startstandardmakeup
\noindent{\ss\bf\color[LabAccent]{CONTEXT / LAB}}\par
\blank[2*big]
{\definedfont[SerifBold at 32pt]\color[LabInk]{#1}\par}
\blank[big]
{\tfa #2\par}
\blank[2*big]
\startMPcode
numeric w; w := \the\textwidth;
fill unitsquare xscaled w yscaled (w*.48) withcolor (.94,.97,.97);
for i=0 upto 7:
 draw (0,w*(.06+i*.045)) .. (w*.45,w*(.44-i*.035)) .. (w,w*(.08+i*.04)) withpen pencircle scaled 1.4 withcolor (.14,.49,.57);
endfor;
fill fullcircle scaled (w*.14) shifted (w*.76,w*.30) withcolor (.82,.53,.28);
\stopMPcode
\blank[2*big]
{\ss\tfb #3\par}\blank[small]{\tfx\color[LabMuted]{#4}\par}
\vfill
{\tfx TEXT / MATHEMATICS / GENERATIVE GRAPHICS\par}
\stopstandardmakeup}
`
	t.Components = []Component{
		{ID: "idea", Name: "Idea card", Kind: "text", Source: `\blank[medium]\framed[width=\textwidth,align=normal,frame=off,background=color,backgroundcolor=LabPaper,offset=3mm]{\color[LabInk]{#1}}\blank[medium]`},
		{ID: "energy", Name: "Energy equation", Kind: "formula", Source: `E = m c^2`},
		{ID: "orbits", Name: "Generative orbits", Kind: "metapost", Source: `numeric u; u:=1cm;
for i=0 upto 5:
 draw fullcircle xscaled (2u+i*.35u) yscaled (1u+i*.24u) rotated (i*12) withpen pencircle scaled .8 withcolor (.14,.49,.57);
endfor;
fill fullcircle scaled .3u withcolor (.82,.53,.28);`},
	}
	paragraph := func(text string) Node { return Node{Type: "paragraph", Content: []Node{{Type: "text", Text: text}}} }
	component := func(id string) Node {
		return Node{Type: "component", Attrs: &Attributes{ComponentID: id, Label: map[string]string{"energy": "Energy equation", "orbits": "Generative orbits"}[id]}}
	}
	card := func(text string) Node {
		return Node{Type: "component_text", Attrs: &Attributes{ComponentID: "idea", Label: "Idea card"}, Content: []Node{{Type: "text", Text: text}}}
	}
	b.Entries[0].Sections = []Section{
		{ID: "body", Title: "A place for your ideas", Kind: "chapter", Format: "structured", Document: &Node{Type: "doc", Content: []Node{
			paragraph("A document can be more than a container for words. Rhythm, space and a few carefully chosen details turn a collection of ideas into something worth reading."),
			card("Make this yours. Every paragraph on these pages is editable. The design belongs to the template; the words belong to you."),
			paragraph("This Welcome book is made from structured pages, reusable components and independent setup files. Change a component once and every instance follows. The Idea card above is an editable text component, not a picture."),
			{Type: "heading", Attrs: &Attributes{Level: 2}, Content: []Node{{Type: "text", Text: "Precision, without the friction"}}},
			paragraph("ConTeXt combines everyday writing with precise mathematics. The equation below is a reusable formula component; its source lives in Template, while its position belongs to this page."), component("energy"),
		}}},
		{ID: "try-tags", Title: "One idea, many expressions", Kind: "chapter", Format: "structured", Document: &Node{Type: "doc", Content: []Node{
			paragraph("These curves are drawn by MetaPost during compilation. They remain sharp at any scale. Open Template → MetaPost figures and change the rule to redraw every occurrence."), component("orbits"),
			card("Try a variation: choose Theme → Warm in Compile tags, then build again. The same content takes on a different accent."),
			paragraph("Choose Reading copy for A5 or Print copy for A4. Each output uses the same writing and proportional design. Languages can bind to shared LTR or RTL setups; fonts and shaping belong to the template."),
			paragraph("To begin your own design, choose Create blank template in Template. To keep this visual language and adapt it, choose Duplicate as new template. Both paths leave this Welcome example available as a reference."),
		}}},
	}
	t.TagCategories = []TagCategory{{ID: "theme", Name: "Theme", Tags: []Tag{{ID: "warm", Name: "Warm"}}}}
	t.FileVariants = map[string][]FileVariant{"typography": {{ID: "warm-type", Tags: []string{"warm"}, Source: t.Setups.Typography + "\\definecolor[LabAccent][h=A25E30]\n"}}}
	return w
}
