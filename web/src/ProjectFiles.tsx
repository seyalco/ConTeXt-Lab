import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SourceEditor } from "./editors";
import type { ProjectFile } from "./types";
const descriptions: Record<string, string> = {
  section: "Writing · independent language content",
  setups: "Template · shared files and tag folders",
  sources: "Resources · images, fonts and references",
  targets: "Build targets · language and output selections",
};
type TreeNode = {
  name: string;
  path: string;
  children: TreeNode[];
  file?: ProjectFile;
};
function makeTree(files: ProjectFile[]): TreeNode[] {
  const roots: TreeNode[] = [];
  for (const file of files) {
    let children = roots,
      path = "";
    const parts = file.path.split("/");
    parts.forEach((name, i) => {
      path += (path ? "/" : "") + name;
      let node = children.find((n) => n.name === name);
      if (!node) {
        node = { name, path, children: [] };
        children.push(node);
      }
      if (i === parts.length - 1) node.file = file;
      children = node.children;
    });
  }
  function sort(nodes: TreeNode[]) {
    nodes.sort(
      (a, b) =>
        Number(!!a.file) - Number(!!b.file) || a.name.localeCompare(b.name),
    );
    nodes.forEach((n) => sort(n.children));
  }
  sort(roots);
  return roots;
}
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
  const [focused, setFocused] = useState("main.tex");
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const tree = useRef<HTMLUListElement>(null);
  const file = files.find((f) => f.path === selected);
  const visible = useMemo(
    () =>
      files.filter((f) =>
        f.path.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [files, search],
  );
  const roots = useMemo(() => makeTree(visible), [visible]);
  const expanded = (path: string) => !!search.trim() || !collapsed.has(path);
  function toggle(path: string) {
    setCollapsed((old) => {
      const next = new Set(old);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }
  function focus(path: string) {
    setFocused(path);
    const row = Array.from(
      tree.current?.querySelectorAll<HTMLButtonElement>('[role="treeitem"]') ||
        [],
    ).find((el) => el.dataset.path === path);
    row?.focus();
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, node: TreeNode) {
    const rows = Array.from(
      tree.current?.querySelectorAll<HTMLButtonElement>('[role="treeitem"]') ||
        [],
    );
    const index = rows.indexOf(e.currentTarget);
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (rows[index + 1]) focus(rows[index + 1].dataset.path!);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (rows[index - 1]) focus(rows[index - 1].dataset.path!);
        break;
      case "Home":
        e.preventDefault();
        if (rows[0]) focus(rows[0].dataset.path!);
        break;
      case "End":
        e.preventDefault();
        if (rows.length) focus(rows[rows.length - 1].dataset.path!);
        break;
      case "ArrowRight":
        e.preventDefault();
        if (!node.file) {
          if (!expanded(node.path)) toggle(node.path);
          else if (node.children[0]) focus(node.children[0].path);
        }
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (!node.file && expanded(node.path) && !search.trim())
          toggle(node.path);
        else if (node.path.includes("/"))
          focus(node.path.slice(0, node.path.lastIndexOf("/")));
        break;
    }
  }
  const allPaths: string[] = [];
  function collect(nodes: TreeNode[]) {
    nodes.forEach((n) => {
      if (!n.file) {
        allPaths.push(n.path);
        collect(n.children);
      }
    });
  }
  collect(roots);
  const visiblePaths: string[] = [];
  function collectVisible(nodes: TreeNode[]) {
    nodes.forEach((n) => {
      visiblePaths.push(n.path);
      if (!n.file && expanded(n.path)) collectVisible(n.children);
    });
  }
  collectVisible(roots);
  const tabStop = visiblePaths.includes(focused) ? focused : visiblePaths[0];
  function render(nodes: TreeNode[], depth = 1) {
    return nodes.map((node) => (
      <li role="none" key={node.path}>
        <button
          role="treeitem"
          aria-level={depth}
          aria-label={node.path + (node.file ? "" : "/")}
          aria-expanded={node.file ? undefined : expanded(node.path)}
          aria-owns={
            !node.file && expanded(node.path)
              ? `tree-group-${encodeURIComponent(node.path)}`
              : undefined
          }
          aria-selected={node.path === selected}
          tabIndex={node.path === tabStop ? 0 : -1}
          data-path={node.path}
          className={`tree-row ${node.path === selected ? "active" : ""}`}
          title={descriptions[node.path] || node.path}
          onFocus={() => setFocused(node.path)}
          onKeyDown={(e) => key(e, node)}
          onClick={() => {
            if (node.file) setSelected(node.path);
            else toggle(node.path);
          }}
        >
          <span className="tree-icon" aria-hidden="true">
            {node.file ? "≡" : expanded(node.path) ? "▾" : "▸"}
          </span>
          <span className="tree-name">
            {node.name}
            {!node.file && "/"}
          </span>
          <small>
            {node.file ? `${node.file.size} B` : node.children.length}
          </small>
        </button>
        {!node.file && expanded(node.path) && (
          <ul role="group" id={`tree-group-${encodeURIComponent(node.path)}`}>
            {render(node.children, depth + 1)}
          </ul>
        )}
      </li>
    ));
  }
  return (
    <div className="project-browser panel">
      <div className="project-tree">
        <h3>Project folders</h3>
        <p className="helper">
          AdvancedKit build/export tree: shared files in parent folders,
          variants in tag folders. Generated from saved content; edit through
          Writing and Template.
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
        <div className="project-tree-controls">
          <button
            className="button secondary"
            onClick={() => setCollapsed(new Set())}
          >
            Expand all
          </button>
          <button
            className="button secondary"
            disabled={!!search.trim()}
            onClick={() => {
              setCollapsed(new Set(allPaths));
              setFocused(roots[0]?.path || "");
            }}
          >
            Collapse all
          </button>
        </div>
        <ul
          className="project-tree-list"
          role="tree"
          aria-label="Project files"
          ref={tree}
        >
          {render(roots)}
        </ul>
        {!visible.length && (
          <p className="helper">
            {loading ? "Loading files…" : "No matching files."}
          </p>
        )}
      </div>
      <div className="project-file">
        <h3 className="project-file-path">{selected}</h3>
        {file?.text !== undefined ? (
          <SourceEditor
            key={selected}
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
