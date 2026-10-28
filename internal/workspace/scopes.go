package workspace

import (
	"errors"
	"strings"
)

// A folder language applies to its subtree. Conflicting nested scopes are rejected.
func (t Template) FolderPath(id string) string {
	for _, f := range t.Folders {
		if f.ID == id {
			if f.ParentID == "" {
				return f.Name
			}
			return t.FolderPath(f.ParentID) + "/" + f.Name
		}
	}
	return ""
}
func (t Template) AssetPath(id string) string {
	if folder := t.AssetFolders[id]; folder != "" {
		return "sources/folders/" + t.FolderPath(folder) + "/" + id
	}
	if fontAssetPattern.MatchString(id) {
		return "sources/fonts/" + id
	}
	return "sources/images/" + id
}
func validateScopes(t Template, languages map[string]bool) error {
	if len(t.Folders) > 50 || len(t.AssetFolders) > 100 {
		return errors.New("too many language scopes or resource folders")
	}
	folders := map[string]AssetFolder{}
	siblings := map[string]bool{}
	for _, f := range t.Folders {
		key := f.ParentID + "/" + f.Name
		if !ValidID(f.ID) || !ValidID(f.Name) || folders[f.ID].ID != "" || siblings[key] || (f.LanguageID != "" && !languages[f.LanguageID]) {
			return errors.New("invalid or duplicate resource folder")
		}
		folders[f.ID] = f
		siblings[key] = true
	}
	for _, folder := range t.Folders {
		seen := map[string]bool{}
		language := ""
		for id := folder.ID; id != ""; {
			f, ok := folders[id]
			if !ok || seen[id] || len(seen) >= 8 {
				return errors.New("missing parent, cyclic or overly deep resource folder")
			}
			if f.LanguageID != "" {
				if language != "" && language != f.LanguageID {
					return errors.New("nested folders cannot have conflicting languages")
				}
				language = f.LanguageID
			}
			seen[id] = true
			id = f.ParentID
		}
	}
	for _, folder := range t.Folders {
		unique := map[string]bool{}
		tags := []string{}
		for _, tag := range t.FolderTags(folder.ID) {
			if !unique[tag] {
				unique[tag] = true
				tags = append(tags, tag)
			}
		}
		if err := validateConditions(tags, TagCatalog(t)); err != nil {
			return err
		}
	}
	for asset, folder := range t.AssetFolders {
		if (!assetPattern.MatchString(asset) && !fontAssetPattern.MatchString(asset)) || folders[folder].ID == "" {
			return errors.New("invalid folder asset assignment")
		}
	}
	return nil
}

// Resource folders are exported once at their organized paths. Existing raw
// sections and attached-font references use the same stable IDs after a move.
func OrganizeResources(p Project, t Template) Project {
	for id := range t.AssetFolders {
		old := "sources/images/" + id
		if fontAssetPattern.MatchString(id) {
			old = "sources/fonts/" + id
		}
		next := t.AssetPath(id)
		if data, ok := p.Files[old]; ok {
			delete(p.Files, old)
			p.Files[next] = data
		}
		p.Main = strings.ReplaceAll(p.Main, old, next)
		for path, data := range p.Files {
			if strings.HasSuffix(path, ".tex") {
				p.Files[path] = []byte(strings.ReplaceAll(string(data), old, next))
			}
		}
	}
	return p
}
