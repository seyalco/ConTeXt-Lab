import { useState } from "react";
import type { Template, Step, FileVariant, Book } from "./types";
import { SourceEditor } from "./editors";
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
  onChange,
  onClose,
}: {
  template: Template;
  onChange: (p: Partial<Template>) => void;
  onClose: () => void;
}) {
  const [categoryName, setCategoryName] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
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
      {template.languages.map((l) => (
        <label key={l.id}>
          Language tag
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
          Output tag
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
            <label key={tag.id}>
              Tag name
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
          ))}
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
                          { id: crypto.randomUUID(), name: names[c.id].trim() },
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
          onChange({
            tag_categories: [
              ...(template.tag_categories || []),
              { id: crypto.randomUUID(), name: categoryName.trim(), tags: [] },
            ],
          });
          setCategoryName("");
        }}
      >
        Add tag category
      </button>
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
        Shared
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
  onSelect,
  onChange,
}: {
  template: Template;
  stage: Step;
  selection: FileSelection;
  onSelect: (v: FileSelection) => void;
  onChange: (p: Partial<Template>) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const custom = template.files?.find(
    (f) => "custom:" + f.id === selection.file && f.stage === stage,
  );
  const file = custom ? "custom:" + custom.id : stageFile[stage];
  const variants = variantsFor(template, file);
  const variant = variants.find((v) => v.id === selection.version);
  const changeVariant = (patch: Partial<FileVariant>) =>
    onChange(
      writeVariants(
        template,
        file,
        variants.map((v) => (v.id === variant?.id ? { ...v, ...patch } : v)),
      ),
    );
  return (
    <div className="panel stage-form file-versions">
      <h3>Files & conditional versions</h3>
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
      <div className="version-tabs">
        <button
          className={!variant ? "active" : ""}
          onClick={() => onSelect({ file, version: "" })}
        >
          Shared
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
          Edit this file's shared settings below. Tagged versions replace that
          file; unrelated shared files are always loaded.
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
