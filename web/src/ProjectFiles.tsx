import { useState } from "react";
import { SourceEditor } from "./editors";
import type { ProjectFile } from "./types";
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
  const file = files.find((f) => f.path === selected);
  return (
    <div className="project-browser panel">
      <div className="project-tree">
        <h3>Standard project</h3>
        <button
          className="button secondary"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh saved files"}
        </button>
        {files.map((f) => (
          <button
            key={f.path}
            className={f.path === selected ? "active" : ""}
            onClick={() => setSelected(f.path)}
          >
            {f.path}
          </button>
        ))}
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
