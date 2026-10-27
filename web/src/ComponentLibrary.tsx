import { useState } from "react";
import type { Component, GeneralComponent, Template } from "./types";
import { defaultGeneralComponents } from "./generalComponents";
import { SourceEditor } from "./editors";
import { ComponentsPanel } from "./StagePanels";
export function ComponentLibrary({
  template,
  onChange,
}: {
  template: Template;
  onChange: (patch: Partial<Template>) => void;
}) {
  const general = template.general_components ?? defaultGeneralComponents();
  const [kind, setKind] = useState<Component["kind"]>("text");
  const [action, setAction] = useState("");
  const update = (id: string, patch: Partial<GeneralComponent>) =>
    onChange({
      general_components: general.map((c) =>
        c.id === id ? { ...c, ...patch } : c,
      ),
    });
  function move(index: number, delta: number) {
    const next = [...general];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange({ general_components: next });
  }
  return (
    <div className="component-library">
      <section
        className="panel stage-form"
        aria-label="General component definitions"
      >
        <h2>General components</h2>
        <p className="helper">
          Choose the building blocks available in Writing, their names and
          order. Each action keeps the document's structure; its ConTeXt
          definition controls the output. #1 is the author's content. Hiding a
          button preserves existing text.
        </p>
        {general.map((c, index) => (
          <div className="general-component-card" key={c.id}>
            <div className="general-component-heading">
              <label>
                Button name
                <input
                  aria-label={`General component name ${c.action}`}
                  value={c.name}
                  onChange={(e) => update(c.id, { name: e.target.value })}
                />
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  aria-label={`Show ${c.action} in Writing`}
                  checked={c.enabled}
                  onChange={(e) => update(c.id, { enabled: e.target.checked })}
                />
                Show in Writing
              </label>
              <div className="step-tools">
                <button
                  aria-label={`Move general component ${c.action} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  aria-label={`Move general component ${c.action} down`}
                  disabled={index === general.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
              </div>
            </div>
            <details>
              <summary>{c.action} · Output definition</summary>
              <SourceEditor
                label={`General definition ${c.action}`}
                value={c.source}
                onChange={(source) => update(c.id, { source })}
              />
            </details>
          </div>
        ))}
        {defaultGeneralComponents().some(
          (c) => !general.some((v) => v.action === c.action),
        ) && (
          <div className="action-group">
            <select
              aria-label="Add general component"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              <option value="">Choose an action…</option>
              {defaultGeneralComponents()
                .filter((c) => !general.some((v) => v.action === c.action))
                .map((c) => (
                  <option key={c.action} value={c.action}>
                    {c.name}
                  </option>
                ))}
            </select>
            <button
              className="button secondary"
              disabled={!action}
              onClick={() => {
                const item = defaultGeneralComponents().find(
                  (c) => c.action === action,
                );
                if (item)
                  onChange({
                    general_components: [
                      ...general,
                      { ...item, enabled: true },
                    ],
                  });
                setAction("");
              }}
            >
              Add general component
            </button>
          </div>
        )}
      </section>
      <section
        className="panel stage-form custom-component-library"
        aria-label="Custom component definitions"
      >
        <h2>Custom components</h2>
        <p className="helper">
          Define your own reusable commands, editable text blocks, symbols,
          formulas and drawings. Writing shows the definitions from this
          template as buttons in its Custom group.
        </p>
        <label>
          Component type
          <select
            aria-label="Custom component type"
            value={kind}
            onChange={(e) => setKind(e.target.value as Component["kind"])}
          >
            <option value="text">Editable text block</option>
            <option value="command">ConTeXt command</option>
            <option value="symbol">Symbol</option>
            <option value="formula">Formula</option>
            <option value="metapost">MetaPost drawing</option>
          </select>
        </label>
        <ComponentsPanel
          kind={kind}
          components={template.components || []}
          onChange={(components) => onChange({ components })}
        />
      </section>
    </div>
  );
}
