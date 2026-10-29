import { useEffect, useState, type ReactNode } from "react";
import { currentProject, json, payload } from "./api";
import type { Book, BuildResult, Template } from "./types";

export type BuildTarget = "book" | "cover" | "template-cover";
type CompilerStatus = { ready: boolean; message: string; backend?: string; root?: string; configurable?: boolean };
type Projects = { projects: { id: string; path: string }[] };

export function BuildLab({ book, template, target, onTarget, onEntry, onOutput, onBuild, building, result, preview }: {
  book: Book; template: Template; target: BuildTarget; onTarget: (value: BuildTarget) => void;
  onEntry: (id: string) => void; onOutput: (id: string) => void; onBuild: () => void;
  building: boolean; result?: BuildResult & { message: string }; preview: ReactNode;
}) {
  const [status, setStatus] = useState<CompilerStatus>();
  const [root, setRoot] = useState("");
  const [outputPath, setOutputPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState<BuildResult>();
  const [error, setError] = useState("");
  async function refresh() {
    try {
      const next = await json<CompilerStatus>("/api/compiler");
      setStatus(next); setRoot(next.root || "");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }
  useEffect(() => {
    void refresh();
    void json<Projects>("/api/projects").then(p => { const path = p.projects.find(v => v.id === currentProject)?.path; setOutputPath(path ? path + "/outputs" : ""); })
      .catch(() => setOutputPath(""));
  }, []);
  async function configure() {
    setBusy(true); setError(""); setTested(undefined);
    try { const next = await json<CompilerStatus>("/api/compiler", payload("PUT", { root })); setStatus(next); setRoot(next.root || ""); window.dispatchEvent(new Event("compiler-configured")); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setError(""); setTested(undefined);
    try { setTested(await json<BuildResult>("/api/compiler/test", { method: "POST" })); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  const rootDirty = !!status?.configurable && root.trim() !== (status.root || "");
  const chosen = template.tag_categories?.map(c => {
    const tag = c.tags.find(t => t.id === book.tags?.[c.id]);
    return tag ? `${c.name}: ${tag.name}` : "";
  }).filter(Boolean) || [];
  return <div className="build-lab">
    <div className="build-lab-controls">
      <section className="panel stage-form build-setup">
        <div className="build-lab-intro"><span className="build-lab-badge">OUTPUTS</span><h2>Build your document</h2></div>
        <p className="helper">Select a language, size and target, then build. Changes are saved before compilation.</p>
        <div className="build-fields">
          <label>Language entry<select aria-label="Build language entry" value={book.entry_id} onChange={e => onEntry(e.target.value)}>{book.entries.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
          <label>Output size<select aria-label="Build output size" value={book.output_id} onChange={e => onOutput(e.target.value)}>{template.outputs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label>What to build<select aria-label="Build target" value={target} onChange={e => onTarget(e.target.value as BuildTarget)}><option value="book">Full book</option><option value="cover">Book cover</option><option value="template-cover">Template cover</option></select></label>
        </div>
        <p className="helper">{chosen.length ? `Active tags: ${chosen.join(" · ")}` : "Custom tags: shared"}. Change tags in the sidebar.</p>
        <div className="actions"><button className="button primary" disabled={building || busy || rootDirty} onClick={onBuild}>{building ? "Building…" : "Build PDF"}</button>
        {result?.pdf_url && <a className="button secondary" href={result.pdf_url} download>Download PDF</a>}</div>
        {outputPath && <p className="helper">Successful PDFs are saved in <code>{outputPath}</code>. The latest successful result is kept for each selection.</p>}
      </section>
      <section className="panel stage-form compiler-panel">
        <div className="build-lab-intro"><span className="build-lab-badge">ENGINE</span><h2>ConTeXt compiler</h2></div>
        <p className={`compiler-indicator ${status?.ready ? "is-ready" : ""}`} role="status"><span aria-hidden="true">●</span> {status ? (status.ready ? "Prerequisites found" : "Setup needed") : "Checking…"}</p>
        <p className="helper">{status?.message}</p>
        {status?.configurable && <>
          <label>LMTX installation folder<input aria-label="LMTX installation folder" value={root} onChange={e => { setRoot(e.target.value); setTested(undefined); }} placeholder="/home/you/context" /></label>
          <p className="helper">Use the dedicated folder containing <code>tex/texmf-*/bin/context</code>. If you already set up ConTeXt LMTX for the MCP server, use its CONTEXT_ROOT folder here.</p>
          <button className="button secondary" disabled={busy || building || !root.trim()} onClick={() => void configure()}>Save compiler folder</button>
        </>}
        {rootDirty && <p className="helper">Save the folder before testing or building.</p>}
        <div className="actions"><button className="button secondary" disabled={busy || building || !status?.ready || rootDirty} onClick={() => void test()}>{busy ? "Testing…" : "Test compiler"}</button><button className="button secondary" disabled={busy || building} onClick={() => void refresh()}>Check again</button></div>
        <p className="helper">A compiler test builds a small PDF in the isolated environment. The first build can take a while while ConTeXt prepares its cache.</p>
        {error && <p className="notice" role="alert">{error}</p>}
        {tested && <div className={tested.success ? "compiler-test-success" : "notice"} role="status"><strong>{tested.success ? "Compiler test passed" : "Compiler test failed"}</strong><details open={!tested.success}><summary>Test log</summary><pre>{tested.log || "No log was returned."}</pre></details></div>}
        {!status?.ready && <details><summary>Installation help</summary>{status?.backend === "podman" ? <p>Check that Podman can access the image named by CONTEXT_LAB_IMAGE. To use an existing local LMTX installation instead, unset CONTEXT_LAB_IMAGE and restart the app.</p> : <><p>On Fedora, install Bubblewrap and util-linux: <code>sudo dnf install bubblewrap util-linux</code>. Install standalone ConTeXt LMTX in a dedicated folder, then save that folder above. Rootless namespaces must be enabled. <a href="https://lmtx.pragma-ade.nl/install-lmtx/installation.pdf" target="_blank" rel="noreferrer">ConTeXt LMTX installation guide</a>.</p><p>The application executes documents in an isolated compiler.</p></>}</details>}
      </section>
    </div>
    <div className="build-lab-preview">{preview}</div>
  </div>;
}
