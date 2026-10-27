import { useState } from "react";
import type { Section, WritingLevel } from "./types";
import { outlinePages } from "./writingOutline";

export function WritingNavigation({
  levels,
  pages,
  selected,
  onSelect,
  onAdd,
  onLevels,
}: {
  levels: WritingLevel[];
  pages: Section[];
  selected: string;
  onSelect: (id: string) => void;
  onAdd: (depth: number, parent: string) => void;
  onLevels: (levels: WritingLevel[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(levels);
  const outline = outlinePages(pages, levels.length);
  const active = outline.find((p) => p.page.id === selected) || outline[0];
  return (
    <section className="writing-navigation" aria-label="Writing navigation">
      <div className="outline-heading">
        <div>
          <strong>Go to your text</strong>
          <p>
            Choose a level from left to right. Each choice shows only its own
            pages.
          </p>
        </div>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setDraft(levels.map((l) => ({ ...l })));
            setEditing(!editing);
          }}
        >
          Customize levels
        </button>
      </div>
      <div className="outline-fields">
        {levels.map((level, index) => {
          const parent = index === 0 ? "" : active?.path[index - 1] || "";
          const available = index === 0 || !!parent;
          const options = available
            ? outline.filter(
                (p) => p.depth === index + 1 && p.parent === parent,
              )
            : [];
          return (
            <div className="outline-field" key={level.id}>
              <label>
                <span>
                  {index + 1}. {level.name}
                </span>
                <select
                  aria-label={`Navigate ${level.name}`}
                  disabled={!available || !options.length}
                  value={active?.path[index] || ""}
                  onChange={(e) => {
                    if (e.target.value) onSelect(e.target.value);
                  }}
                >
                  <option value="">
                    {available
                      ? `Choose ${level.name}`
                      : `Choose ${levels[index - 1].name} first`}
                  </option>
                  {options.map(({ page }, i) => (
                    <option key={page.id} value={page.id}>
                      {i + 1}. {page.title || "Untitled page"}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="outline-add"
                aria-label={`Add ${level.name}`}
                disabled={!available || pages.length >= 200}
                onClick={() => onAdd(index + 1, parent)}
              >
                + Add {level.name}
              </button>
            </div>
          );
        })}
      </div>
      {editing && (
        <div className="outline-settings" aria-label="Writing level settings">
          <p>
            Levels are shared by this book's languages. Names guide navigation;
            the page heading and its Template definition control the PDF.
          </p>
          {draft.map((level, index) => (
            <label key={level.id}>
              {`Level ${index + 1} name`}
              <input
                aria-label={`Level ${index + 1} name`}
                dir="auto"
                maxLength={100}
                value={level.name}
                onChange={(e) =>
                  setDraft(
                    draft.map((l, i) =>
                      i === index ? { ...l, name: e.target.value } : l,
                    ),
                  )
                }
              />
            </label>
          ))}
          <div className="outline-actions">
            <button
              type="button"
              className="button secondary"
              disabled={draft.length >= 8}
              onClick={() =>
                setDraft([
                  ...draft,
                  {
                    id: crypto.randomUUID(),
                    name: `Level ${draft.length + 1}`,
                  },
                ])
              }
            >
              Add level
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={draft.length <= 1}
              onClick={() => setDraft(draft.slice(0, -1))}
            >
              Remove last level
            </button>
            <button
              type="button"
              className="button primary"
              disabled={draft.some((l) => !l.name.trim())}
              onClick={() => {
                onLevels(draft.map((l) => ({ ...l, name: l.name.trim() })));
                setEditing(false);
              }}
            >
              Apply levels
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
          <p className="helper">
            Removing a level keeps every page and its text at the nearest
            remaining level. Up to 8 levels.
          </p>
        </div>
      )}
    </section>
  );
}
