package workspace

import (
	"errors"
	"fmt"
	"strings"
)

var GeneralActions = map[string]string{"paragraph": "LabParagraph", "chapter": "LabChapter", "section": "LabSection", "subsection": "LabSubsection", "bold": "LabBold", "italic": "LabItalic", "quote": "LabQuote", "code": "LabCode"}

func DefaultGeneralComponents() []GeneralComponent {
	return []GeneralComponent{
		{"paragraph", "Paragraph", "paragraph", `#1\par`, true},
		{"chapter", "Chapter", "chapter", `\chapter{#1}`, true},
		{"section", "Section", "section", `\section{#1}`, true},
		{"bold", "Bold", "bold", `{\bf #1}`, true},
		{"italic", "Italic", "italic", `{\em #1}`, true},
		{"quote", "Quote", "quote", `\startnarrower #1\stopnarrower`, true},
		{"subsection", "Subsection", "subsection", `\subsection{#1}`, false},
		{"code", "Inline code", "code", `{\tt #1}`, false},
	}
}
func validateGeneralComponents(items []GeneralComponent) error {
	if len(items) > len(GeneralActions) {
		return errors.New("too many general components")
	}
	ids, actions := map[string]bool{}, map[string]bool{}
	for _, c := range items {
		if !ValidID(c.ID) || ids[c.ID] || GeneralActions[c.Action] == "" || actions[c.Action] || strings.TrimSpace(c.Name) == "" || len(c.Name) > 200 || len(c.Source) > 256*1024 {
			return errors.New("invalid general component")
		}
		ids[c.ID] = true
		actions[c.Action] = true
	}
	return nil
}
func GeneralSetup(t Template) string {
	// Runtime fallbacks preserve existing document semantics even when a control
	// is hidden. Explicit template definitions override those defaults by action.
	items := DefaultGeneralComponents()
	overrides := map[string]GeneralComponent{}
	for _, c := range t.GeneralComponents {
		overrides[c.Action] = c
	}
	var out strings.Builder
	for _, c := range items {
		if v, ok := overrides[c.Action]; ok {
			c = v
		}
		fmt.Fprintf(&out, "\\unexpanded\\def\\%s#1{%s}\n", GeneralActions[c.Action], c.Source)
	}
	return out.String()
}
func validateComponentKinds(n *Node, components []Component) error {
	if n == nil {
		return nil
	}
	if n.Type == "component_text" || n.Type == "component" {
		found := false
		for _, c := range components {
			if n.Attrs != nil && c.ID == n.Attrs.ComponentID {
				found = true
				if (n.Type == "component_text") != (c.Kind == "text") {
					return errors.New("component content does not match its template definition")
				}
			}
		}
		if !found {
			return errors.New("unknown custom component")
		}
	}
	for _, child := range n.Content {
		if err := validateComponentKinds(&child, components); err != nil {
			return err
		}
	}
	return nil
}
