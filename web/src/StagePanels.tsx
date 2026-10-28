import { apiURL } from "./api";
import { newTagID } from "./tagPaths";
import { useState } from "react";
import type {
  Asset,
  Author,
  Component,
  Cover,
  OutputProfile,
  Template,
} from "./types";
import { SourceEditor } from "./editors";
export function AuthorPanel({
  value,
  onChange,
}: {
  value: Author;
  onChange: (v: Author) => void;
}) {
  return (
    <div className="panel stage-form">
      <h2>Author details</h2>
      <p className="helper">
        Project metadata is separate from your chapters. The author name can
        also appear on the cover.
      </p>
      {(["name", "organization", "email"] as const).map((key) => (
        <label key={key}>
          {key === "name"
            ? "Author name"
            : key === "email"
              ? "Email"
              : "Organization"}
          <input
            dir="auto"
            aria-label={`Author ${key}`}
            value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}
export function CoverPanel({
  cover,
  author,
  bookTitle,
  assets,
  onChange,
  fieldDefaults = {},
  design = false,
}: {
  fieldDefaults?: Record<string, string>;
  design?: boolean;
  cover: Cover;
  author: Author;
  bookTitle: string;
  assets: Asset[];
  onChange: (v: Cover) => void;
}) {
  const [fieldName, setFieldName] = useState("");
  const [fieldError, setFieldError] = useState("");
  const fields = [
    ...new Set([
      ...Object.keys(fieldDefaults),
      ...Object.keys(cover.fields || {}),
    ]),
  ];
  return (
    <div className="panel stage-form">
      <h2>{design ? "Cover fields & defaults" : "Cover content"}</h2>
      <p className="helper">
        Edit only what belongs on the cover. Use Preview cover to render this
        page without the book body.
      </p>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={cover.enabled}
          onChange={(e) => onChange({ ...cover, enabled: e.target.checked })}
        />
        Include cover in the complete book
      </label>
      {(["title", "subtitle", "author", "date"] as const).map((key) => (
        <label key={key}>
          {key[0].toUpperCase() + key.slice(1)}
          <input
            aria-label={`Cover ${key}`}
            dir="auto"
            value={cover[key]}
            placeholder={
              key === "title" ? bookTitle : key === "author" ? author.name : ""
            }
            onChange={(e) => onChange({ ...cover, [key]: e.target.value })}
          />
        </label>
      ))}
      <div className="custom-cover-fields">
        {fields.map((key) => (
          <label key={key}>
            <span className="custom-field-heading">
              <span>{key.replace(/[-_]/g, " ")}</span>
              {design && (
                <button
                  className="button secondary"
                  aria-label={`Remove cover field ${key}`}
                  onClick={() => {
                    const next = { ...cover.fields };
                    delete next[key];
                    onChange({ ...cover, fields: next });
                  }}
                >
                  Remove
                </button>
              )}
            </span>
            <input
              aria-label={`Cover field ${key}`}
              dir="auto"
              value={cover.fields?.[key] ?? fieldDefaults[key] ?? ""}
              onChange={(e) =>
                onChange({
                  ...cover,
                  fields: { ...cover.fields, [key]: e.target.value },
                })
              }
            />
            {design && <code>{`\\getvariable{labcover}{${key}}`}</code>}
          </label>
        ))}
        {design && (
          <>
            <p className="helper">
              Add any fields your design needs, such as institution or link.
              Place them anywhere using the design source below.
            </p>
            <label>
              New field key
              <input
                aria-label="New cover field key"
                placeholder="institution"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
              />
            </label>
            <button
              className="button secondary"
              onClick={() => {
                if (
                  !/^[a-zA-Z0-9_-]{1,64}$/.test(fieldName) ||
                  fields.includes(fieldName) ||
                  fields.length >= 32
                ) {
                  setFieldError(
                    "Use a unique key of 1–64 letters, digits, hyphens or underscores (up to 32 fields).",
                  );
                  return;
                }
                onChange({
                  ...cover,
                  fields: { ...cover.fields, [fieldName]: "" },
                });
                setFieldName("");
                setFieldError("");
              }}
            >
              Add cover field
            </button>
            {fieldError && <p role="alert">{fieldError}</p>}
          </>
        )}
      </div>
      <label>
        Cover image
        <select
          aria-label="Cover image"
          value={cover.image_id || ""}
          onChange={(e) => onChange({ ...cover, image_id: e.target.value })}
        >
          <option value="">No image</option>
          {assets
            .filter((a) => a.media_type.startsWith("image/"))
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
export function CoverDraft({
  cover,
  author,
  title,
}: {
  cover: Cover;
  author: Author;
  title: string;
}) {
  return (
    <div className="cover-draft" aria-label="Cover draft">
      <small>CONTENT DRAFT · BUILD FOR ACTUAL DESIGN</small>
      <h1 dir="auto">{cover.title || title}</h1>
      <p dir="auto">{cover.subtitle}</p>
      {cover.image_id && (
        <img
          src={apiURL(`/api/assets/${cover.image_id}`)}
          alt="Cover illustration"
        />
      )}
      <strong dir="auto">{cover.author || author.name}</strong>
      <span dir="auto">{cover.date}</span>
    </div>
  );
}
export function OutputsPanel({
  template,
  selected,
  onSelect,
  onChange,
}: {
  template: Template;
  selected: string;
  onSelect: (id: string) => void;
  onChange: (outputs: OutputProfile[]) => void;
}) {
  function update(id: string, patch: Partial<OutputProfile>) {
    onChange(
      template.outputs.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    );
  }
  return (
    <div className="panel stage-form">
      <div className="library-heading">
        <div>
          <h2>Output profiles</h2>
          <p className="helper">
            Reuse the same sections and sources across several sizes. These
            settings belong to the design, not the text-maker.
          </p>
        </div>
        <button
          className="button secondary"
          onClick={() => {
            const id = newTagID(
              "output_" + (template.outputs.length + 1),
              template,
            );
            onChange([
              ...template.outputs,
              { id, name: "New output", paper_size: "A5", layout: "" },
            ]);
            onSelect(id);
          }}
        >
          Add output profile
        </button>
      </div>
      <div className="output-tabs tabs" role="group" aria-label="Output sizes">
        {template.outputs.map((o) => (
          <button
            key={o.id}
            className={`tab${o.id === selected ? " active" : ""}`}
            aria-pressed={o.id === selected}
            onClick={() => onSelect(o.id)}
          >
            {o.name}
          </button>
        ))}
      </div>
      {template.outputs
        .filter((o) => o.id === selected)
        .map((o) => (
          <div
            key={o.id}
            className={`output-card${o.id === selected ? " selected" : ""}`}
          >
            <label>
              Profile name
              <input
                aria-label="Output profile name"
                value={o.name}
                onChange={(e) => update(o.id, { name: e.target.value })}
              />
            </label>
            <label>
              Page size
              <select
                aria-label={`Page size for ${o.name}`}
                value={o.paper_size}
                onChange={(e) =>
                  update(o.id, {
                    paper_size: e.target.value as OutputProfile["paper_size"],
                    ...(e.target.value === "custom"
                      ? {
                          width_mm: o.width_mm || 148,
                          height_mm: o.height_mm || 210,
                        }
                      : {}),
                  })
                }
              >
                <option value="">From custom setup</option>
                <option value="A5">A5</option>
                <option value="A4">A4</option>
                <option value="letter">Letter</option>
                <option value="custom">Custom size</option>
              </select>
            </label>
            {o.paper_size === "custom" && (
              <div className="reference-fields">
                <label>
                  Width (mm)
                  <input
                    type="number"
                    min="20"
                    max="2000"
                    aria-label={`Width for ${o.name}`}
                    value={o.width_mm || 148}
                    onChange={(e) =>
                      update(o.id, { width_mm: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Height (mm)
                  <input
                    type="number"
                    min="20"
                    max="2000"
                    aria-label={`Height for ${o.name}`}
                    value={o.height_mm || 210}
                    onChange={(e) =>
                      update(o.id, { height_mm: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
            )}
            <button className="button secondary" onClick={() => onSelect(o.id)}>
              {selected === o.id ? "Selected for this book" : "Use this output"}
            </button>
            <details>
              <summary>Additional layout for this output</summary>
              <SourceEditor
                label={`Layout source for ${o.name}`}
                value={o.layout}
                onChange={(layout) => update(o.id, { layout })}
              />
            </details>
          </div>
        ))}
    </div>
  );
}
export function ComponentsPanel({
  kind,
  components,
  onChange,
}: {
  kind: Component["kind"];
  components: Component[];
  onChange: (c: Component[]) => void;
}) {
  const names = {
    symbol: "Symbols",
    formula: "Formulas",
    metapost: "MetaPost figures",
    command: "Custom commands",
    text: "Text components",
  };
  const defaults = {
    symbol: "\\blackrule[width=1em,height=1em]",
    formula: "E = mc^2",
    metapost: "draw fullcircle scaled 2cm withcolor blue;",
    command: "\\framed{A reusable block}",
    text: "\\startframedtext #1\\stopframedtext",
  };
  function update(id: string, patch: Partial<Component>) {
    onChange(components.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }
  return (
    <div className="panel stage-form">
      <div className="library-heading">
        <div>
          <h2>{names[kind]}</h2>
          <p className="helper">
            Define reusable {names[kind].toLowerCase()} for this template, then
            insert them from the text-maker. Content stores an identifier; the
            definition stays in setups/.
          </p>
        </div>
        <button
          className="button secondary"
          onClick={() =>
            onChange([
              ...components,
              {
                id: crypto.randomUUID(),
                name: "Untitled " + kind,
                kind,
                source: defaults[kind],
              },
            ])
          }
        >
          Add {kind}
        </button>
      </div>
      {components
        .filter((c) => c.kind === kind)
        .map((c) => (
          <div className="component-card" key={c.id}>
            <label>
              Name
              <input
                aria-label={`${kind} name`}
                value={c.name}
                onChange={(e) => update(c.id, { name: e.target.value })}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                aria-label={`Show custom component ${c.name}`}
                checked={!c.hidden}
                onChange={(e) => update(c.id, { hidden: !e.target.checked })}
              />
              Show in Writing
            </label>
            {kind === "text" && (
              <p className="helper">
                Use #1 for the author's editable text. The definition stays in
                Template; text and formatting stay in the page.
              </p>
            )}
            <SourceEditor
              label={`${kind} definition`}
              value={c.source}
              onChange={(source) => update(c.id, { source })}
            />
          </div>
        ))}
    </div>
  );
}
