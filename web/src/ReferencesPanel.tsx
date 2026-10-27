import type { Reference } from "./types";
export function ReferencesPanel({
  references,
  onChange,
  onInsert,
  canInsert,
}: {
  references: Reference[];
  onChange: (references: Reference[]) => void;
  onInsert: (id: string) => void;
  canInsert: boolean;
}) {
  function update(id: string, patch: Partial<Reference>) {
    onChange(references.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  return (
    <div className="library-panel">
      <div className="library-heading">
        <div>
          <h3>Books & sources</h3>
          <p>
            Keep research beside your writing. Citations are exported as
            footnotes.
          </p>
        </div>
        <button
          className="button secondary"
          onClick={() =>
            onChange([
              ...references,
              {
                id: crypto.randomUUID(),
                title: "Untitled source",
                author: "",
                year: "",
                url: "",
              },
            ])
          }
        >
          Add source
        </button>
      </div>
      {!references.length && (
        <p className="empty">
          Add a book, article, or web source for this document.
        </p>
      )}
      {references.map((r) => (
        <div className="reference-card" key={r.id}>
          <label>
            Title
            <input
              aria-label="Source title"
              dir="auto"
              value={r.title}
              onChange={(e) => update(r.id, { title: e.target.value })}
            />
          </label>
          <div className="reference-fields">
            <label>
              Author
              <input
                aria-label="Source author"
                dir="auto"
                value={r.author}
                onChange={(e) => update(r.id, { author: e.target.value })}
              />
            </label>
            <label>
              Year
              <input
                aria-label="Source year"
                value={r.year}
                onChange={(e) => update(r.id, { year: e.target.value })}
              />
            </label>
          </div>
          <label>
            URL or identifier
            <input
              aria-label="Source URL"
              dir="ltr"
              value={r.url}
              onChange={(e) => update(r.id, { url: e.target.value })}
            />
          </label>
          {canInsert && (
            <button
              className="button secondary"
              disabled={!r.title.trim()}
              onClick={() => onInsert(r.id)}
            >
              Insert citation in book
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
