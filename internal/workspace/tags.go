package workspace

import (
	"errors"
	"fmt"
	"strings"
)

type Tag struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}
type TagCategory struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Tags []Tag  `json:"tags"`
}
type FileVariant struct {
	ID     string   `json:"id"`
	Tags   []string `json:"tags"`
	Source string   `json:"source"`
}
type TemplateFile struct {
	ID       string        `json:"id"`
	Name     string        `json:"name"`
	Stage    string        `json:"stage"`
	Source   string        `json:"source"`
	Variants []FileVariant `json:"variants,omitempty"`
}

var BuiltinFiles = map[string]bool{"resources": true, "layout": true, "typography": true, "metadata": true, "components": true, "symbols": true, "formulas": true, "metapost": true, "references": true, "cover": true, "direction": true, "general": true, "custom": true, "text-components": true}

func TagCatalog(t Template) map[string]string {
	catalog := map[string]string{}
	for _, l := range t.Languages {
		catalog["language:"+l.ID] = "language"
	}
	for _, o := range t.Outputs {
		catalog["output:"+o.ID] = "output"
	}
	for _, c := range t.TagCategories {
		for _, tag := range c.Tags {
			catalog[tag.ID] = c.ID
		}
	}
	return catalog
}
func ActiveTags(b Book, entry Entry, output OutputProfile) map[string]bool {
	active := map[string]bool{"language:" + entry.LanguageID: true, "output:" + output.ID: true}
	for _, tag := range b.Tags {
		if tag != "" {
			active[tag] = true
		}
	}
	return active
}
func tagsMatch(tags []string, active map[string]bool) bool {
	for _, tag := range tags {
		if !active[tag] {
			return false
		}
	}
	return true
}

// Shared is a fallback, never an additional execution of a file with a matching version.
// A multi-tag condition is AND. The most specific match wins; equally specific
// matches are an explicit error rather than map-order dependent compilation.
func ResolveVersion(shared string, variants []FileVariant, active map[string]bool) (string, bool, error) {
	selected := -1
	specificity := -1
	ambiguous := false
	for i, v := range variants {
		if tagsMatch(v.Tags, active) {
			if len(v.Tags) > specificity {
				selected = i
				specificity = len(v.Tags)
				ambiguous = false
			} else if len(v.Tags) == specificity {
				ambiguous = true
			}
		}
	}
	if ambiguous {
		matches := []string{}
		for _, version := range variants {
			if tagsMatch(version.Tags, active) && len(version.Tags) == specificity {
				matches = append(matches, version.ID+" ["+strings.Join(version.Tags, ", ")+"]")
			}
		}
		return "", false, fmt.Errorf("multiple equally specific file versions match the active tags: %s; add a combined-tag version or change the selection", strings.Join(matches, "; "))
	}
	if selected >= 0 {
		return variants[selected].Source, true, nil
	}
	return shared, false, nil
}
func validateConditions(tags []string, catalog map[string]string) error {
	seen := map[string]bool{}
	for _, tag := range tags {
		category, ok := catalog[tag]
		if !ok || seen[category] {
			return errors.New("unknown tag or multiple tags from one category in a condition")
		}
		seen[category] = true
	}
	return nil
}
func validateTags(t Template) error {
	if len(t.TagCategories) > 20 || len(t.Files) > 100 || len(t.FileVariants) > len(BuiltinFiles) {
		return errors.New("too many tag categories or template files")
	}
	ids := map[string]bool{"language": true, "output": true}
	count := 0
	for _, c := range t.TagCategories {
		if !ValidID(c.ID) || ids[c.ID] || c.Name == "" || len(c.Name) > 200 {
			return errors.New("invalid tag category")
		}
		ids[c.ID] = true
		for _, tag := range c.Tags {
			count++
			if !ValidID(tag.ID) || ids[tag.ID] || tag.Name == "" || len(tag.Name) > 200 || count > 200 {
				return errors.New("invalid or duplicate tag")
			}
			ids[tag.ID] = true
		}
	}
	catalog := TagCatalog(t)
	check := func(variants []FileVariant) error {
		if len(variants) > 100 {
			return errors.New("too many versions for one file")
		}
		seen := map[string]bool{}
		for _, v := range variants {
			if !ValidID(v.ID) || seen[v.ID] || len(v.Tags) == 0 || len(v.Source) > 256*1024 {
				return errors.New("invalid conditional file version")
			}
			seen[v.ID] = true
			if err := validateConditions(v.Tags, catalog); err != nil {
				return err
			}
		}
		return nil
	}
	for name, variants := range t.FileVariants {
		if !BuiltinFiles[name] {
			return fmt.Errorf("unknown built-in file %s", name)
		}
		if err := check(variants); err != nil {
			return err
		}
	}
	files := map[string]bool{}
	for _, f := range t.Files {
		if !ValidID(f.ID) || files[f.ID] || f.Name == "" || len(f.Name) > 200 || !WorkflowSteps[f.Stage] || len(f.Source) > 256*1024 {
			return errors.New("invalid custom setup file")
		}
		files[f.ID] = true
		if err := check(f.Variants); err != nil {
			return err
		}
	}
	for _, f := range t.Folders {
		if err := validateConditions(f.Tags, catalog); err != nil {
			return err
		}
	}
	return nil
}
func ValidateTagSelection(b Book, t Template) error {
	if len(b.Tags) > len(t.TagCategories) {
		return errors.New("too many active tag selections")
	}
	catalog := TagCatalog(t)
	for category, tag := range b.Tags {
		if category == "language" || category == "output" || catalog[tag] != category {
			return errors.New("invalid active tag selection")
		}
	}
	return nil
}
func (t Template) FolderTags(id string) []string {
	for _, f := range t.Folders {
		if f.ID == id {
			tags := append([]string{}, f.Tags...)
			if f.LanguageID != "" {
				tags = append(tags, "language:"+f.LanguageID)
			}
			return append(tags, t.FolderTags(f.ParentID)...)
		}
	}
	return nil
}
