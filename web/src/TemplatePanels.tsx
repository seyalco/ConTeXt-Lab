import { apiURL } from "./api";
import type { Asset, LanguageProfile, Template } from "./types";
import { SourceEditor } from "./editors";
import { useState } from "react";
export function LanguagesPanel({
  languages,
  onChange,
}: {
  languages: LanguageProfile[];
  onChange: (languages: LanguageProfile[]) => void;
}) {
  function edit(id: string, patch: Partial<LanguageProfile>) {
    onChange(languages.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }
  return (
    <div className="panel stage-form">
      <div className="library-heading">
        <div>
          <h2>Template languages</h2>
          <p className="helper">
            Define language entry points available to authors. Each book entry
            gets its own language section directory. Shared design and resources
            stay outside author pages.
          </p>
        </div>
        <button
          className="button secondary"
          onClick={() => {
            let id = "language-" + (languages.length + 1);
            while (languages.some((l) => l.id === id)) id += "x";
            onChange([
              ...languages,
              {
                id,
                name: "New language",
                code: "en",
                direction: "ltr",
                typography: "",
              },
            ]);
          }}
        >
          Add template language
        </button>
      </div>
      {languages.map((l) => (
        <div key={l.id} className="component-card">
          <label>
            Language name
            <input
              aria-label="Language name"
              value={l.name}
              onChange={(e) => edit(l.id, { name: e.target.value })}
            />
          </label>
          <label>
            ConTeXt language code
            <input
              aria-label={`Language code for ${l.name}`}
              value={l.code}
              onChange={(e) => edit(l.id, { code: e.target.value })}
            />
          </label>
          <label>
            Direction
            <select
              aria-label={`Direction for ${l.name}`}
              value={l.direction}
              onChange={(e) =>
                edit(l.id, {
                  direction: e.target.value as LanguageProfile["direction"],
                })
              }
            >
              <option value="">Preserve custom setup</option>
              <option value="ltr">Left to right</option>
              <option value="rtl">Right to left</option>
            </select>
          </label>
          <details>
            <summary>Typography for this language</summary>
            <SourceEditor
              label={`Typography for ${l.name}`}
              value={l.typography}
              onChange={(typography) => edit(l.id, { typography })}
            />
          </details>
        </div>
      ))}
    </div>
  );
}
export function TemplateResources({
  assets,
  template,
  onAttach,
  onUpload,
  onError,
}: {
  assets: Asset[];
  template: Template;
  onAttach: (ids: string[]) => void;
  onUpload: (file: File) => Promise<void>;
  onError: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="panel stage-form">
      <h2>Template resources</h2>
      <p className="helper">
        Attach shared images used by cover designs, symbols or commands. These
        files belong to sources/; this does not insert anything into author
        pages.
      </p>
      <label className="button secondary upload-label">
        {busy ? "Uploading…" : "Upload template image"}
        <input
          type="file"
          aria-label="Upload template image"
          accept="image/png,image/jpeg"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            try {
              await onUpload(file);
            } catch (error) {
              onError(String(error));
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
      </label>
      <div className="asset-grid">
        {assets
          .filter((a) => a.media_type.startsWith("image/"))
          .map((a) => (
            <label className="asset-card" key={a.id}>
              <img src={apiURL(`/api/assets/${a.id}`)} alt="" />
              <strong>{a.name}</strong>
              <code>{`sources/images/${a.id}`}</code>
              <input
                type="checkbox"
                aria-label={`Attach ${a.name} to template`}
                checked={(template.images || []).includes(a.id)}
                onChange={(e) =>
                  onAttach(
                    e.target.checked
                      ? [...(template.images || []), a.id]
                      : (template.images || []).filter((id) => id !== a.id),
                  )
                }
              />
            </label>
          ))}
      </div>
    </div>
  );
}
