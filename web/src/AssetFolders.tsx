import { TagConditions, tagCategories } from "./Tags";
import { useState } from "react";
import type { Asset, Template, AssetFolder } from "./types";
export function folderPath(folders: AssetFolder[], id: string): string {
  const folder = folders.find((f) => f.id === id);
  return folder
    ? (folder.parent_id ? folderPath(folders, folder.parent_id) + "/" : "") +
        folder.name
    : "";
}
export function AssetFolders({
  template,
  assets,
  selected,
  onSelect,
  onChange,
}: {
  template: Template;
  assets: Asset[];
  selected: string;
  onSelect: (id: string) => void;
  onChange: (patch: Partial<Template>) => void;
}) {
  const [name, setName] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState("");
  const folders = template.folders || [];
  const folder = folders.find((f) => f.id === selected);
  const items = assets.filter(
    (a) =>
      selected === "*" || (template.asset_folders?.[a.id] || "") === selected,
  );
  return (
    <div className="panel stage-form folder-library">
      <h3>Resource folders</h3>
      <p className="helper">
        Organize images and fonts. A folder can be shared or belong to a
        language; subfolders inherit that language. Moving files preserves their
        references.
      </p>
      <div className="folder-layout">
        <nav aria-label="Resource folders">
          <button
            className={`folder-item${selected === "*" ? " active" : ""}`}
            onClick={() => onSelect("*")}
          >
            All files
          </button>
          <button
            className={`folder-item${selected === "" ? " active" : ""}`}
            onClick={() => onSelect("")}
          >
            Unfiled
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              className={`folder-item${selected === f.id ? " active" : ""}`}
              onClick={() => onSelect(f.id)}
            >
              {folderPath(folders, f.id)}{" "}
              <small>
                {(f.tags || [])
                  .map(
                    (id) =>
                      tagCategories(template)
                        .flatMap((c) => c.tags)
                        .find((tag) => tag.id === id)?.name || id,
                  )
                  .join(" + ") ||
                  template.languages.find((l) => l.id === f.language_id)
                    ?.name ||
                  "Inherited / shared"}
              </small>
            </button>
          ))}
        </nav>
        <div>
          <div className="folder-create">
            <label>
              Folder name
              <input
                aria-label="New resource folder name"
                value={name}
                placeholder="fa"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <TagConditions
              template={template}
              value={tags}
              onChange={setTags}
              label="New folder condition"
            />
            <button
              className="button secondary"
              onClick={() => {
                const parent = selected === "*" ? "" : selected;
                if (
                  !/^[a-zA-Z0-9_-]{1,64}$/.test(name) ||
                  folders.some(
                    (f) => (f.parent_id || "") === parent && f.name === name,
                  ) ||
                  folders.length >= 50
                ) {
                  setError(
                    "Use a unique folder name with letters, digits, hyphens or underscores (maximum 50 folders).",
                  );
                  return;
                }
                const ancestors: AssetFolder[] = [];
                let next = folder;
                while (next) {
                  ancestors.push(next);
                  next = folders.find((f) => f.id === next?.parent_id);
                }
                const inherited = ancestors.flatMap((f) => [
                  ...(f.tags || []),
                  ...(f.language_id ? ["language:" + f.language_id] : []),
                ]);
                const categoryFor = (id: string) =>
                  tagCategories(template).find((c) =>
                    c.tags.some((t) => t.id === id),
                  )?.id;
                if (
                  ancestors.length >= 8 ||
                  tags.some((tag) =>
                    inherited.some(
                      (parent) =>
                        categoryFor(parent) === categoryFor(tag) &&
                        parent !== tag,
                    ),
                  )
                ) {
                  setError(
                    "Subfolders cannot conflict with parent conditions or exceed eight levels.",
                  );
                  return;
                }
                const id = crypto.randomUUID();
                onChange({
                  folders: [...folders, { id, name, parent_id: parent, tags }],
                });
                onSelect(id);
                setName("");
                setTags([]);
                setError("");
              }}
            >
              {folder ? "Create subfolder" : "Create folder"}
            </button>
          </div>
          {folder && (
            <p className="helper">
              New uploads go to{" "}
              <code>Sources/Folders/{folderPath(folders, folder.id)}</code>.
              Choose All files to create another root folder.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {folder && (
            <details>
              <summary>Folder conditions</summary>
              <TagConditions
                template={template}
                value={folder.tags || []}
                label="Folder condition"
                onChange={(tags) =>
                  onChange({
                    folders: folders.map((f) =>
                      f.id === folder.id ? { ...f, tags } : f,
                    ),
                  })
                }
              />
              <p className="helper">
                Parent conditions also apply. Tags from the same category must
                agree.
              </p>
            </details>
          )}
          <div className="folder-files">
            {items.map((asset) => (
              <label key={asset.id}>
                <span dir="auto">
                  {asset.name}
                  <code>
                    {template.asset_folders?.[asset.id]
                      ? `Sources/Folders/${folderPath(folders, template.asset_folders[asset.id])}/${asset.id}`
                      : asset.id}
                  </code>
                </span>
                <select
                  aria-label={`Folder for ${asset.name}`}
                  value={template.asset_folders?.[asset.id] || ""}
                  onChange={(e) => {
                    const assignments = { ...template.asset_folders };
                    if (e.target.value) assignments[asset.id] = e.target.value;
                    else delete assignments[asset.id];
                    onChange({ asset_folders: assignments });
                  }}
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {folderPath(folders, f.id)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
