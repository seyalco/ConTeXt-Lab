import { useState } from "react";
import type { Template, Step, FileVariant, Book } from "./types";
import { SourceEditor } from "./editors";
import {
  setupPath,
  selectedTags,
  sameConditions,
  newTagID,
  tagFolders,
} from "./tagPaths";
export const stageFile: Record<Step, string> = {
  author: "metadata",
  cover: "cover",
  references: "references",
  media: "resources",
  fonts: "typography",
  layout: "layout",
  symbols: "symbols",
  formulas: "formulas",
  metapost: "metapost",
  languages: "direction",
  components: "components",
};
export const tagCategories = (t: Template) => [
  {
    id: "language",
    name: "Language",
    tags: t.languages.map((l) => ({ id: "language:" + l.id, name: l.name })),
  },
  {
    id: "output",
    name: "Output size",
    tags: t.outputs.map((o) => ({ id: "output:" + o.id, name: o.name })),
  },
  ...(t.tag_categories || []),
];
const tagName = (t: Template, id: string) =>
  tagCategories(t)
    .flatMap((c) => c.tags)
    .find((tag) => tag.id === id)?.name || id;
export function TagConditions({
  template,
  value,
  onChange,
  label,
}: {
  template: Template;
  value: string[];
  onChange: (v: string[]) => void;
  label: string;
}) {
  return (
    <div className="tag-conditions">
      {tagCategories(template).map((c) => (
        <label key={c.id}>
          {c.name}
          <select
            aria-label={`${label}: ${c.name}`}
            value={
              value.find((id) => c.tags.some((tag) => tag.id === id)) || ""
            }
            onChange={(e) =>
              onChange([
                ...value.filter((id) => !c.tags.some((tag) => tag.id === id)),
                ...(e.target.value ? [e.target.value] : []),
              ])
            }
          >
            <option value="">Any / shared</option>
            {c.tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
export function ActiveTags({
  template,
  book,
  onLanguage,
  onOutput,
  onTags,
  onManage,
}: {
  template: Template;
  book: Book;
  onLanguage: (id: string) => void;
  onOutput: (id: string) => void;
  onTags: (tags: Record<string, string>) => void;
  onManage: () => void;
}) {
  const entry =
    book.entries.find((e) => e.id === book.entry_id) || book.entries[0];
  return (
    <section className="active-tags" aria-label="Compile tags">
      <div className="sidebar-label">COMPILE TAGS</div>
      {tagCategories(template).map((c) => (
        <label key={c.id}>
          {c.name}
          <select
            aria-label={`Compile tag: ${c.name}`}
            value={
              c.id === "language"
                ? "language:" + entry.language_id
                : c.id === "output"
                  ? "output:" + book.output_id
                  : book.tags?.[c.id] || ""
            }
            onChange={(e) => {
              if (c.id === "language") onLanguage(e.target.value.slice(9));
              else if (c.id === "output") onOutput(e.target.value.slice(7));
              else {
                const tags = { ...book.tags };
                if (e.target.value) tags[c.id] = e.target.value;
                else delete tags[c.id];
                onTags(tags);
              }
            }}
          >
            {c.id !== "language" && c.id !== "output" && (
              <option value="">Shared / no tag</option>
            )}
            {c.tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button className="button secondary" onClick={onManage}>
        Manage tags
      </button>
    </section>
  );
}
export function TagManager({
  template,
  books,
  onChange,
  onClose,
}: {
  template: Template;
  books: Book[];
  onChange: (p: Partial<Template>) => void;
  onClose: () => void;
}) {
  const [categoryName, setCategoryName] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const aliases = tagFolders(template);
  const usage = (id: string) =>
    [
      ...Object.values(template.file_variants || {}).flat(),
      ...(template.files || []).flatMap((f) => f.variants || []),
      ...(template.folders || []),
    ].filter((v) => v.tags?.includes(id)).length +
    books.filter(
      (b) =>
        b.template_id === template.id &&
        Object.values(b.tags || {}).includes(id),
    ).length;
  const addPreset = (name: string, labels: string[]) => {
    const category = {
      id: newTagID(name, template),
      name,
      tags: [] as { id: string; name: string }[],
    };
    labels.forEach((label) =>
      category.tags.push({
        id: newTagID(label, {
          ...template,
          tag_categories: [...(template.tag_categories || []), category],
        }),
        name: label,
      }),
    );
    onChange({
      tag_categories: [...(template.tag_categories || []), category],
    });
  };
  return (
    <section className="panel stage-form tag-manager" aria-label="Tag manager">
      <div className="custom-field-heading">
        <h2>Categories & tags</h2>
        <button className="button secondary" onClick={onClose}>
          Close tag manager
        </button>
      </div>
      <p className="helper">
        Language and output tags follow the template definitions. Add other
        categories such as edition or audience. Choose one active tag per
        category. File conditions may combine categories.
      </p>
      <div className="tag-presets" aria-label="Tag category starters">
        {(
          [
            ["Edition", ["Student", "Teacher"]],
            ["Theme", ["Screen", "Printed"]],
          ] as [string, string[]][]
        ).map(([name, labels]) => (
          <button
            key={name}
            className="button secondary"
            disabled={template.tag_categories?.some(
              (c) => c.name.toLowerCase() === name.toLowerCase(),
            )}
            onClick={() => addPreset(name, labels)}
          >
            Add {name.toLowerCase()} tags
          </button>
        ))}
      </div>
      <p className="helper">
        Names can change without breaking bindings. Unused tags can be removed;
        tags used by a file, folder or book must be detached first.
      </p>
      {template.languages.map((l) => (
        <label key={l.id}>
          Language tag <code>setups/{aliases["language:" + l.id]}/</code>
          <input
            aria-label={`Language tag name ${l.code || l.id}`}
            value={l.name}
            onChange={(e) =>
              onChange({
                languages: template.languages.map((v) =>
                  v.id === l.id ? { ...v, name: e.target.value } : v,
                ),
              })
            }
          />
        </label>
      ))}
      {template.outputs.map((o) => (
        <label key={o.id}>
          Output tag <code>setups/{aliases["output:" + o.id]}/</code>
          <input
            aria-label={`Output tag name ${o.id}`}
            value={o.name}
            onChange={(e) =>
              onChange({
                outputs: template.outputs.map((v) =>
                  v.id === o.id ? { ...v, name: e.target.value } : v,
                ),
              })
            }
          />
        </label>
      ))}
      {(template.tag_categories || []).map((c) => (
        <div className="component-card" key={c.id}>
          <label>
            Category name
            <input
              aria-label={`Category name ${c.id}`}
              value={c.name}
              onChange={(e) =>
                onChange({
                  tag_categories: template.tag_categories?.map((v) =>
                    v.id === c.id ? { ...v, name: e.target.value } : v,
                  ),
                })
              }
            />
          </label>
          {c.tags.map((tag) => (
            <div className="tag-management-row" key={tag.id}>
              <label>
                Tag name <code>{aliases[tag.id]}/</code>
                <input
                  aria-label={`Tag name ${tag.id}`}
                  value={tag.name}
                  onChange={(e) =>
                    onChange({
                      tag_categories: template.tag_categories?.map((v) =>
                        v.id === c.id
                          ? {
                              ...v,
                              tags: v.tags.map((x) =>
                                x.id === tag.id
                                  ? { ...x, name: e.target.value }
                                  : x,
                              ),
                            }
                          : v,
                      ),
                    })
                  }
                />
              </label>
              <button
                className="button secondary"
                aria-label={`Remove tag ${tag.name}`}
                disabled={usage(tag.id) > 0}
                title={
                  usage(tag.id) > 0
                    ? "Used by a file, resource folder or book; detach it first"
                    : "Remove unused tag"
                }
                onClick={() =>
                  onChange({
                    tag_categories: template.tag_categories?.map((v) =>
                      v.id === c.id
                        ? { ...v, tags: v.tags.filter((t) => t.id !== tag.id) }
                        : v,
                    ),
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="button secondary"
            aria-label={`Remove category ${c.name}`}
            disabled={c.tags.some((tag) => usage(tag.id) > 0)}
            onClick={() =>
              onChange({
                tag_categories: template.tag_categories?.filter(
                  (v) => v.id !== c.id,
                ),
              })
            }
          >
            Remove unused category
          </button>
          <label>
            New tag
            <input
              aria-label={`New tag in ${c.name}`}
              value={names[c.id] || ""}
              onChange={(e) => setNames({ ...names, [c.id]: e.target.value })}
            />
          </label>
          <button
            className="button secondary"
            disabled={!names[c.id]?.trim()}
            onClick={() => {
              onChange({
                tag_categories: template.tag_categories?.map((v) =>
                  v.id === c.id
                    ? {
                        ...v,
                        tags: [
                          ...v.tags,
                          {
                            id: newTagID(names[c.id], template),
                            name: names[c.id].trim(),
                          },
                        ],
                      }
                    : v,
                ),
              });
              setNames({ ...names, [c.id]: "" });
            }}
          >
            Add tag to {c.name}
          </button>
        </div>
      ))}
      <label>
        New category
        <input
          aria-label="New tag category"
          placeholder="Edition"
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
        />
      </label>
      <button
        className="button secondary"
        disabled={!categoryName.trim()}
        onClick={() => {
          if (
            tagCategories(template).some(
              (c) => c.name.toLowerCase() === categoryName.trim().toLowerCase(),
            )
          ) {
            setError("A category with this name already exists.");
            return;
          }
          onChange({
            tag_categories: [
              ...(template.tag_categories || []),
              {
                id: newTagID(categoryName, template),
                name: categoryName.trim(),
                tags: [],
              },
            ],
          });
          setError("");
          setCategoryName("");
        }}
      >
        Add tag category
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export interface FileSelection {
  file: string;
  version: string;
}
const variantsFor = (t: Template, file: string) =>
  file.startsWith("custom:")
    ? t.files?.find((f) => f.id === file.slice(7))?.variants || []
    : t.file_variants?.[file] || [];
const nativeSource = (t: Template, stage: Step, tag = "") => {
  if (stage === "languages" && tag.startsWith("language:")) {
    const l = t.languages.find((v) => v.id === tag.slice(9));
    if (l)
      return `${l.code ? "\\mainlanguage[" + l.code + "]\n" : ""}${l.direction ? "\\setupdirections[bidi=global,method=one]\n\\setupalign[" + (l.direction === "rtl" ? "r2l" : "l2r") + "]\n" : ""}${l.typography}`;
  }
  return stageFile[stage] in t.setups
    ? t.setups[stageFile[stage] as keyof Template["setups"]]
    : "";
};
function writeVariants(
  t: Template,
  file: string,
  variants: FileVariant[],
): Partial<Template> {
  return file.startsWith("custom:")
    ? {
        files: t.files?.map((f) =>
          f.id === file.slice(7) ? { ...f, variants } : f,
        ),
      }
    : { file_variants: { ...t.file_variants, [file]: variants } };
}
export function StageTags({
  template,
  stage,
  onSelect,
  onChange,
}: {
  template: Template;
  stage: Step;
  onSelect: (v: FileSelection) => void;
  onChange: (p: Partial<Template>) => void;
}) {
  const entries = [
    {
      file: stageFile[stage],
      variants: variantsFor(template, stageFile[stage]),
    },
    ...(template.files || [])
      .filter((f) => f.stage === stage)
      .map((f) => ({ file: "custom:" + f.id, variants: f.variants || [] })),
  ];
  return (
    <div className="stage-tags">
      <button onClick={() => onSelect({ file: stageFile[stage], version: "" })}>
        {stage === "languages" ? "Language defaults" : "Shared"}
      </button>
      {entries.flatMap((item) =>
        item.variants.map((v) => (
          <button
            key={item.file + v.id}
            title={v.tags.map((id) => tagName(template, id)).join(" + ")}
            onClick={() => onSelect({ file: item.file, version: v.id })}
          >
            {v.tags.map((id) => tagName(template, id)).join(" + ")}
          </button>
        )),
      )}
      <select
        aria-label={`Add tag version to ${stage}`}
        value=""
        onChange={(e) => {
          if (!e.target.value) return;
          const existing = variantsFor(template, stageFile[stage]).find((v) =>
            sameConditions(v.tags, [e.target.value]),
          );
          if (existing) {
            onSelect({ file: stageFile[stage], version: existing.id });
            return;
          }
          const variant = {
            id: crypto.randomUUID(),
            tags: [e.target.value],
            source: nativeSource(template, stage, e.target.value),
          };
          onChange(
            writeVariants(template, stageFile[stage], [
              ...variantsFor(template, stageFile[stage]),
              variant,
            ]),
          );
          onSelect({ file: stageFile[stage], version: variant.id });
        }}
      >
        <option value="">+ Tag version</option>
        {tagCategories(template).map((c) => (
          <optgroup key={c.id} label={c.name}>
            {c.tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
export function FileVersions({
  template,
  stage,
  selection,
  book,
  onSelect,
  onChange,
  onActivate,
}: {
  onActivate: (category: string, tag: string) => void;
  template: Template;
  stage: Step;
  book: Book;
  selection: FileSelection;
  onSelect: (v: FileSelection) => void;
  onChange: (p: Partial<Template>) => void;
}) {
  const [name, setName] = useState("");
  const [newTagName, setNewTagName] = useState("");
  const [category, setCategory] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [activate, setActivate] = useState(true);
  const [error, setError] = useState("");
  const custom = template.files?.find(
    (f) => "custom:" + f.id === selection.file && f.stage === stage,
  );
  const file = custom ? "custom:" + custom.id : stageFile[stage];
  const variants = variantsFor(template, file);
  const variant = variants.find((v) => v.id === selection.version);
  const changeVariant = (patch: Partial<FileVariant>) => {
    if (
      patch.tags &&
      variants.some(
        (v) => v.id !== variant?.id && sameConditions(v.tags, patch.tags!),
      )
    ) {
      setError(
        "This folder already has a version of this file. Select it instead of creating a duplicate.",
      );
      return;
    }
    setError("");
    onChange(
      writeVariants(
        template,
        file,
        variants.map((v) => (v.id === variant?.id ? { ...v, ...patch } : v)),
      ),
    );
  };
  const active = new Set(selectedTags(book));
  const matching = variants.filter((v) =>
    v.tags.every((tag) => active.has(tag)),
  );
  const rank = Math.max(0, ...matching.map((v) => v.tags.length));
  const winners = matching.filter((v) => v.tags.length === rank);
  const conflict = winners.length > 1;
  const nativeLanguage =
    book.entries.find((e) => e.id === book.entry_id)?.language_id ||
    book.entries[0].language_id;
  const nativeTags =
    file === "direction"
      ? ["language:" + nativeLanguage]
      : file === "resources" &&
          template.folders?.some((f) => f.tags?.length || f.language_id)
        ? selectedTags(book)
        : [];
  const compiledPath = setupPath(
    template,
    file,
    winners[0]?.tags || nativeTags,
  );
  const editingPath =
    file === "direction" && !variant
      ? template.languages
          .map((l) => setupPath(template, file, ["language:" + l.id]))
          .join(", ")
      : setupPath(template, file, variant?.tags || []);
  return (
    <div className="panel stage-form file-versions">
      <h3>Files & tag folders</h3>
      <p className="helper">
        Shared files live in the parent. Put only differences in a tag folder;
        each stage owns its own files.
      </p>
      <details className="new-file-tag">
        <summary>Create a tag for this file</summary>
        <p className="helper">1. Choose a category (for example Edition). 2. Name a tag (for example Teacher). 3. Edit the copied source below. This version replaces Shared only when its tag is selected in Compile tags.</p>
        <label>Category<select aria-label="Category for new file tag" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">New category…</option>
          {(template.tag_categories || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        {!category && <label>New category name<input aria-label="File tag category name" value={newCategoryName} placeholder="Edition" onChange={e => setNewCategoryName(e.target.value)} /></label>}
        <label>Tag name<input aria-label="New file tag name" value={newTagName} placeholder="Teacher" onChange={e => setNewTagName(e.target.value)} /></label>
        <label><input type="checkbox" checked={activate} onChange={e => setActivate(e.target.checked)} /> Select this tag for the next build</label>
        <button className="button secondary" disabled={!newTagName.trim() || (!category && !newCategoryName.trim())} onClick={() => {
          const categories = template.tag_categories || [];
          let chosen = categories.find(c => c.id === category);
          if (category && !chosen) { setCategory(""); setError("That category was removed. Choose a category again."); return; }
          if (!chosen) {
            if (tagCategories(template).some(c => c.name.toLowerCase() === newCategoryName.trim().toLowerCase())) {
              setError("That category already exists. Select it above; language and size tags are created in their own stages."); return;
            }
            chosen = { id: newTagID(newCategoryName, template), name: newCategoryName.trim(), tags: [] };
          }
          if (chosen.tags.some(t => t.name.toLowerCase() === newTagName.trim().toLowerCase())) {
            setError("That tag already exists. Choose it from Add file tag version below."); return;
          }
          const nextTemplate = { ...template, tag_categories: category ? categories : [...categories, chosen] };
          const tag = { id: newTagID(newTagName, nextTemplate), name: newTagName.trim() };
          const next = { id: crypto.randomUUID(), tags: [tag.id], source: variant?.source ?? custom?.source ?? nativeSource(template, stage, "language:" + nativeLanguage) };
          onChange({ ...writeVariants(template, file, [...variants, next]), tag_categories: nextTemplate.tag_categories.map(c => c.id === chosen!.id ? { ...c, tags: [...c.tags, tag] } : c) });
          if (activate) onActivate(chosen.id, tag.id);
          onSelect({ file, version: next.id });
          setCategory(chosen.id); setNewTagName(""); setNewCategoryName(""); setError("");
        }}>Create tag and file version</button>
        <p className="helper">A tag can be reused in any stage. For language tags use Languages → Add language; for size tags use Page sizes → Add output profile. Shared requires no tag.</p>
      </details>
      <p className="file-location" aria-label="Editing file path">
        <strong>Editing:</strong> <code>{editingPath}</code>
      </p>
      <p
        className={conflict ? "notice" : "helper"}
        aria-label="Selected file version"
      >
        {conflict ? (
          "Conflict: equally specific folders match. Add a combined-tag version or change the conditions."
        ) : (
          <>
            For the current compile tags: <code>{compiledPath}</code>
          </>
        )}
      </p>
      <div className="tabs file-tabs">
        <button
          className={`tab${!custom ? " active" : ""}`}
          onClick={() => onSelect({ file: stageFile[stage], version: "" })}
        >
          {stageFile[stage]}.tex
        </button>
        {template.files
          ?.filter((f) => f.stage === stage)
          .map((f) => (
            <button
              key={f.id}
              className={`tab${f.id === custom?.id ? " active" : ""}`}
              onClick={() => onSelect({ file: "custom:" + f.id, version: "" })}
            >
              {f.name}.tex
            </button>
          ))}
      </div>
      <button
        className="button secondary"
        onClick={() => {
          const tags = selectedTags(book);
          const existing = variants.find((v) => sameConditions(v.tags, tags));
          if (existing) {
            onSelect({ file, version: existing.id });
            setError("");
            return;
          }
          const next = {
            id: crypto.randomUUID(),
            tags,
            source:
              variant?.source ??
              custom?.source ??
              nativeSource(template, stage, "language:" + nativeLanguage),
          };
          onChange(writeVariants(template, file, [...variants, next]));
          onSelect({ file, version: next.id });
          setError("");
        }}
      >
        Add version for current tags
      </button>
      <div className="version-tabs">
        <button
          className={!variant ? "active" : ""}
          onClick={() => onSelect({ file, version: "" })}
        >
          {file === "direction" ? "Language defaults" : "Shared"}
        </button>
        {variants.map((v) => (
          <button
            key={v.id}
            className={variant?.id === v.id ? "active" : ""}
            onClick={() => onSelect({ file, version: v.id })}
          >
            {v.tags.map((id) => tagName(template, id)).join(" + ")}
          </button>
        ))}
        <select
          aria-label="Add file tag version"
          value=""
          onChange={(e) => {
            if (!e.target.value) return;
            const existing = variants.find((v) =>
              sameConditions(v.tags, [e.target.value]),
            );
            if (existing) {
              onSelect({ file, version: existing.id });
              return;
            }
            const next = {
              id: crypto.randomUUID(),
              tags: [e.target.value],
              source:
                custom?.source || nativeSource(template, stage, e.target.value),
            };
            onChange(writeVariants(template, file, [...variants, next]));
            onSelect({ file, version: next.id });
          }}
        >
          <option value="">+ Tag version</option>
          {tagCategories(template).map((c) => (
            <optgroup key={c.id} label={c.name}>
              {c.tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {variant && (
        <>
          <TagConditions
            template={template}
            value={variant.tags}
            label="File condition"
            onChange={(tags) => {
              if (tags.length) changeVariant({ tags });
              else
                setError(
                  "A conditional version needs at least one tag. Use Shared for unconditional content.",
                );
            }}
          />
          <p className="helper">
            All selected conditions must match. This version replaces Shared for
            this file. A more specific combination wins; equal matches stop the
            build with a conflict.
          </p>
        </>
      )}
      {(variant || custom) && (
        <SourceEditor
          key={`${file}:${variant?.id || "shared"}`}
          label="Conditional file source"
          value={variant?.source ?? custom?.source ?? ""}
          onChange={(source) => {
            if (variant) changeVariant({ source });
            else if (custom)
              onChange({
                files: template.files?.map((f) =>
                  f.id === custom.id ? { ...f, source } : f,
                ),
              });
          }}
        />
      )}
      {variant && (
        <button
          className="button secondary"
          onClick={() => {
            onChange(
              writeVariants(
                template,
                file,
                variants.filter((v) => v.id !== variant.id),
              ),
            );
            onSelect({ file, version: "" });
          }}
        >
          Remove file version
        </button>
      )}
      {!variant && !custom && (
        <p className="helper">
          {file === "direction"
            ? "Edit each language's defaults below. Each language has its own file; English is not a shared fallback."
            : "Edit this file's shared settings below. Tagged versions replace that file; unrelated shared files are always loaded."}
        </p>
      )}
      <details>
        <summary>Add another setup file</summary>
        <label>
          File name
          <input
            aria-label="New setup file name"
            placeholder="direction"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          className="button secondary"
          onClick={() => {
            const id = name.trim().replace(/\.tex$/, "");
            if (
              !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
              template.files?.some((f) => f.id === id)
            ) {
              setError(
                "Use a unique file name with letters, digits, hyphens or underscores.",
              );
              return;
            }
            onChange({
              files: [
                ...(template.files || []),
                { id, name: id, stage, source: "" },
              ],
            });
            onSelect({ file: "custom:" + id, version: "" });
            setName("");
            setError("");
          }}
        >
          Create setup file
        </button>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

