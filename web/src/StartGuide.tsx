import { useEffect, useState } from "react";
import { json } from "./api";

export function StartGuide({ onWrite, onDesign, onTags, onOutput }: {
  onWrite: () => void; onDesign: () => void; onTags: () => void; onOutput: () => void;
}) {
  const [status, setStatus] = useState<{ ready: boolean; message: string }>();
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try { setStatus(await json("/api/compiler")); }
    catch (e) { setStatus({ ready: false, message: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  }
  useEffect(() => { void check(); }, []);
  return <details className="panel start-guide">
    <summary>Start here · from a sample to your first PDF</summary>
    <p>New project creates an independent copy of Welcome: two editable chapters, a cover, A5/A4 sizes and mathematics, MetaPost graphics and a Warm theme example. To try it in an existing installation, choose Open Welcome example in the sidebar.</p>
    <p><a className="button secondary" href="/welcome.pdf" target="_blank" rel="noreferrer">View compiled Welcome sample</a></p>
    <p className="helper">This bundled PDF shows the original sample. Build PDF compiles your current edits with the configured local engine.</p>
    <ol>
      <li><button className="button secondary" onClick={onWrite}>1. Edit the sample text</button><p>Change the page title and its text. Book &amp; cover details holds the title, author and cover content.</p></li>
      <li><button className="button secondary" onClick={onDesign}>2. Shape the design</button><p>Rename the template, then edit Fonts, Page sizes or Cover design. Shared is your base design. Duplicate as new template keeps a second design within the project.</p></li>
      <li><button className="button secondary" onClick={onTags}>3. Explore tags</button><p>Try Theme → Warm in Compile tags. In any design stage, open Files &amp; tag folders → Create a tag for this file. Choose a category, name the tag and edit its copied source. For assets, create a resource folder and choose its conditions. Tags apply only when selected for the build.</p></li>
      <li><button className="button secondary" onClick={onOutput}>4. Prepare the full book</button><p>Choose Reading copy (A5) or Print copy (A4), then Build PDF in the header. Building saves your edits first. The preview provides the PDF; Export ZIP preserves the generated project sources. Cover design previews only the cover.</p></li>
    </ol>
    <div className="compiler-status" role="status">
      <strong>{busy ? "Checking compiler…" : status?.ready ? "Compiler prerequisites found" : "Compiler setup needed"}</strong>
      <p>{status?.message}</p>
      <button className="button secondary" disabled={busy} onClick={() => void check()}>Check compiler again</button>
    </div>
    {!status?.ready && <p className="helper">The app does not download a compiler automatically. Start it with <code>CONTEXT_LAB_IMAGE=your-local-context-image ./bin/context-lab</code>. The image must provide the <code>context</code> command and support rootless Podman. You can still edit and export ZIP while setting it up. See README → Compile a PDF for requirements.</p>}
  </details>;
}
