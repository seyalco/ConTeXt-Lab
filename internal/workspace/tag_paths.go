package workspace

import (
	"path"
	"sort"
	"strings"
)

// Folder aliases are filesystem-safe; bindings continue to use stable tag IDs.
func TagFolders(t Template) map[string]string {
	result := map[string]string{}
	used := map[string]bool{}
	add := func(id, preferred string) {
		name := strings.ToLower(strings.ReplaceAll(preferred, "-", "_"))
		if !ValidID(name) {
			name = strings.ToLower(strings.ReplaceAll(id, ":", "_"))
		}
		if len(name) > 48 {
			name = name[:48]
		}
		candidate := name
		for used[candidate] {
			candidate += "_"
		}
		used[candidate] = true
		result[id] = candidate
	}
	for _, language := range t.Languages {
		name := language.ID
		if language.Code != "" {
			name = language.Code
		}
		add("language:"+language.ID, name)
	}
	for _, output := range t.Outputs {
		add("output:"+output.ID, output.ID)
	}
	for _, category := range t.TagCategories {
		for _, tag := range category.Tags {
			add(tag.ID, tag.ID)
		}
	}
	return result
}

func ConditionFolder(t Template, tags []string) string {
	aliases := TagFolders(t)
	catalog := TagCatalog(t)
	ordered := append([]string{}, tags...)
	rank := func(id string) string {
		category := catalog[id]
		if category == "language" {
			return "0" + id
		}
		if category == "output" {
			return "1" + id
		}
		return "2" + category + ":" + id
	}
	sort.Slice(ordered, func(i, j int) bool { return rank(ordered[i]) < rank(ordered[j]) })
	parts := []string{}
	for _, tag := range ordered {
		parts = append(parts, aliases[tag])
	}
	combined := strings.Join(parts, "-")
	if len(combined) > 180 {
		return strings.Join(parts, "/")
	}
	return combined
}

func ConditionalPath(t Template, base string, tags []string) string {
	if len(tags) == 0 {
		return base
	}
	return path.Dir(base) + "/" + ConditionFolder(t, tags) + "/" + path.Base(base)
}

func ResolvedFilePath(t Template, base string, variants []FileVariant, active map[string]bool) (string, error) {
	_, matched, err := ResolveVersion("", variants, active)
	if err != nil || !matched {
		return base, err
	}
	best := FileVariant{}
	for _, version := range variants {
		if tagsMatch(version.Tags, active) && len(version.Tags) > len(best.Tags) {
			best = version
		}
	}
	return ConditionalPath(t, base, best.Tags), nil
}
