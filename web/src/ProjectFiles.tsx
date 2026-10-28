import { useState } from "react";
import { SourceEditor } from "./editors";
import type { ProjectFile } from "./types";
const descriptions: Record<string, string> = {
  section: "Writing · independent language content",
  setups: "Template · shared files and tag folders",
  sources: "Resources · images, fonts and references",
  targets: "Build targets · language and output selections",
};
export function ProjectFiles({
  files,
  loading,
  onRefresh,
}: {
  files: ProjectFile[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const [selected, setSelected] = useState("main.tex");
  const [search, setSearch] = useState("");
  const file = files.find((f) => f.path === selected);
  const visible = files.filter((f) =>
    f.path.toLowerCase().includes(search.toLowerCase()),
  );
  const button = (f: ProjectFile) => (
    <button
      key={f.path}
      className={f.path === selected ? "active" : ""}
      title={f.path}
      onClick={() => setSelected(f.path)}
    >
      {f.path}
    </button>
  );
  return (
    <div className="project-browser panel">
      <div className="project-tree">
        <h3>Project folders</h3>
        <p className="helper">
          Shared files stay in the parent. Language and output differences live
          inside that component's tag folders.
        </p>
        <button
          className="button secondary"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh saved files"}
        </button>
        <label>
          Find a file
          <input
            aria-label="Find project file"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="fa/ or cover.tex"
          />
        </label>
        {visible.filter((f) => !f.path.includes("/")).map(button)}
        {Object.entries(descriptions).map(([root, label]) => {
          const children = visible.filter((f) => f.path.startsWith(root + "/"));
          return (
            children.length > 0 && (
              <details className="component-file-group" key={root} open>
                <summary>
                  {root}/ <small>{label}</small>
                </summary>
                {children.map(button)}
              </details>
            )
          );
        })}
        {!visible.length && <p className="helper">No matching files.</p>}
      </div>
      <div className="project-file">
        <h3>{selected}</h3>
        {file?.text !== undefined ? (
          <SourceEditor
            label="Project file source"
            value={file.text}
            readOnly
          />
        ) : (
          <p className="helper">
            {file
              ? `Binary resource · ${file.size} bytes`
              : "Save and refresh to inspect the project files."}
          </p>
        )}
      </div>
    </div>
  );
}
