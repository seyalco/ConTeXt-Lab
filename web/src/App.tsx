import { messages as m } from "./messages";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { json, payload, request } from "./api";
import {
  SourceEditor,
  WritingEditor,
  type SourceHandle,
  type WritingHandle,
} from "./editors";
import { FontsPanel } from "./FontsPanel";
import { persianPreset } from "./persianPreset";
import { MediaPanel } from "./MediaPanel";
import { ReferencesPanel } from "./ReferencesPanel";
import {
  emptyDocument,
  type Book,
  type BuildResult,
  type DocumentNode,
  type Skill,
  type Template,
  type Workspace,
  type Asset,
} from "./types";

type Section = "writing" | "templates" | "skills";
const uid = () => crypto.randomUUID();
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
function words(node?: DocumentNode): string {
  return node?.text || (node?.content || []).map(words).join(" ");
}
function Item({
  title,
  subtitle,
  active,
  icon,
  onClick,
}: {
  title: string;
  subtitle: string;
  active: boolean;
  icon: string;
  onClick: () => void;
}) {
  return (
    <button className={`item${active ? " active" : ""}`} onClick={onClick}>
      <span className="item-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="item-text">
        <strong dir="auto">{title || m.untitled}</strong>
        <small>{subtitle}</small>
      </span>
    </button>
  );
}
function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>
          {title}
          <span className="period">.</span>
        </h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function App() {
  const [workspace, setWorkspace] = useState<Workspace>();
  const live = useRef<Workspace | undefined>(undefined);
  const [section, setSection] = useState<Section>("writing");
  const [bookID, setBookID] = useState("");
  const [templateID, setTemplateID] = useState("");
  const [skillID, setSkillID] = useState("");
  const [tab, setTab] = useState<"write" | "source" | "references" | "media">(
    "write",
  );
  const writer = useRef<WritingHandle>(null);
  const rawEditor = useRef<SourceHandle>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    json<Asset[]>("/api/assets")
      .then(setAssets)
      .catch((error) => setToast(errorText(error)));
  }, []);
  const [source, setSource] = useState("");
  const [sourceLoading, setSourceLoading] = useState(false);
  const [toast, setToast] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const changes = useRef(0);
  const saved = useRef(0);
  const [dirty, setDirty] = useState(false);
  const [building, setBuilding] = useState(false);
  const [results, setResults] = useState<
    Record<string, BuildResult & { message: string }>
  >({});
  useEffect(() => {
    let active = true;
    json<Workspace>("/api/workspace")
      .then((data) => {
        if (!active) return;
        live.current = data;
        setWorkspace(data);
        setBookID(data.books[0].id);
        setTemplateID(data.templates[0].id);
        setSkillID(data.skills[0].id);
      })
      .catch((error) => {
        if (active) setLoadError(errorText(error));
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 7000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (changes.current !== saved.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);
  function change(update: (old: Workspace) => Workspace) {
    if (!live.current) return;
    const next = update(live.current);
    live.current = next;
    setWorkspace(next);
    changes.current++;
    setDirty(true);
  }
  function editBook(patch: Partial<Book>) {
    change((w) => ({
      ...w,
      books: w.books.map((b) => (b.id === bookID ? { ...b, ...patch } : b)),
    }));
  }
  function editTemplate(patch: Partial<Template>) {
    change((w) => ({
      ...w,
      templates: w.templates.map((t) =>
        t.id === templateID ? { ...t, ...patch } : t,
      ),
    }));
  }
  function editSkill(patch: Partial<Skill>) {
    change((w) => ({
      ...w,
      skills: w.skills.map((s) => (s.id === skillID ? { ...s, ...patch } : s)),
    }));
  }
  async function save() {
    if (!live.current) return;
    if (savingRef.current) throw new Error("A save is already in progress.");
    if (changes.current === saved.current) return;
    savingRef.current = true;
    setSaving(true);
    const stamp = changes.current;
    const snapshot = structuredClone(live.current);
    try {
      const result = await json<Workspace>(
        "/api/workspace",
        payload("PUT", snapshot),
      );
      const next = { ...live.current!, revision: result.revision };
      live.current = next;
      setWorkspace(next);
      saved.current = stamp;
      setDirty(changes.current !== saved.current);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const saveAction = () => {
    void save().catch((error) => setToast(errorText(error)));
  };
  // A stable listener reads the latest save callback, including the current workspace revision.
  const saveRef = useRef(saveAction);
  saveRef.current = saveAction;
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);
  async function buildPDF() {
    const id = bookID;
    setBuilding(true);
    try {
      await save();
      if (changes.current !== saved.current)
        throw new Error("Your text changed during saving. Please build again.");
      const stamp = changes.current;
      const result = await json<BuildResult>(
        "/api/build",
        payload("POST", { book_id: id, revision: live.current!.revision }),
      );
      setResults((old) => ({
        ...old,
        [id]: {
          ...result,
          pdf_url: result.pdf_url || old[id]?.pdf_url || null,
          message: result.success
            ? changes.current === stamp
              ? "Your PDF is ready."
              : "PDF built from an earlier version. Build again for your latest changes."
            : "Build failed. The last successful PDF is retained; see the log.",
        },
      }));
    } catch (error) {
      setResults((old) => ({
        ...old,
        [id]: {
          success: false,
          log: "",
          pdf_url: old[id]?.pdf_url || null,
          message: errorText(error),
        },
      }));
    } finally {
      setBuilding(false);
    }
  }
  async function uploadImage(file: File) {
    if (file.size > 5 * 1024 * 1024)
      throw new Error("Choose a file smaller than 5 MiB.");
    const data = new FormData();
    data.append("file", file);
    const asset = await json<Asset>("/api/assets", {
      method: "POST",
      body: data,
    });
    setAssets((old) => [...old, asset]);
  }
  function insertFigure(asset: Asset, caption: string, width: number) {
    setTab("write");
    requestAnimationFrame(() => {
      if (book?.mode === "structured")
        writer.current?.insertFigure(asset.id, caption, width);
      else {
        const map: Record<string, string> = {
          "\\": "\\letterbackslash{}",
          "{": "\\letterleftbrace{}",
          "}": "\\letterrightbrace{}",
          "%": "\\letterpercent{}",
          "#": "\\letterhash{}",
          _: "\\letterunderscore{}",
          $: "\\letterdollar{}",
          "&": "\\letterampersand{}",
          "^": "\\letterhat{}",
          "~": "\\lettertilde{}",
        };
        const safe = caption.replace(/[\\{}%#_$&^~]/g, (c) => map[c]);
        rawEditor.current?.insert(
          `\n\\placefigure[here]{${safe}}{\\externalfigure[${asset.id}][width=${(width / 100).toFixed(2)}\\textwidth]}\n`,
        );
      }
    });
  }
  function insertCitation(id: string) {
    setTab("write");
    requestAnimationFrame(() => writer.current?.insertCitation(id));
  }
  async function exportProject() {
    setExporting(true);
    try {
      await save();
      if (changes.current !== saved.current)
        throw new Error("Save the latest edits before exporting.");
      const response = await request(
        `/api/export/${bookID}?revision=${live.current!.revision}`,
      );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "context-lab-project.zip";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setToast(errorText(error));
    } finally {
      setExporting(false);
    }
  }
  async function showSource() {
    const id = bookID;
    setSourceLoading(true);
    setTab("source");
    setSource("");
    try {
      await save();
      if (changes.current !== saved.current)
        throw new Error("Save the latest changes and refresh the source.");
      setSource(await (await request(`/api/source/${id}`)).text());
    } catch (error) {
      setToast(errorText(error));
    } finally {
      setSourceLoading(false);
    }
  }
  useEffect(() => {
    if (!bookID) return;
    let active = true;
    void fetch(`/api/pdf/${bookID}`, { method: "HEAD" })
      .then((response) => {
        if (active && response.ok)
          setResults((old) => ({
            ...old,
            [bookID]: old[bookID] || {
              success: true,
              log: "",
              pdf_url: `/api/pdf/${bookID}`,
              message:
                "Last successful PDF. Build again to include your latest edits.",
            },
          }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bookID]);
  function newBook(mode: Book["mode"]) {
    const id = uid();
    change((w) => ({
      ...w,
      books: [
        ...w.books,
        {
          id,
          title: "Untitled book",
          mode,
          body: "",
          template_id: w.templates[0].id,
          ...(mode === "structured" ? { document: emptyDocument() } : {}),
        },
      ],
    }));
    setBookID(id);
    setTab("write");
  }
  function newTemplate() {
    const id = uid();
    change((w) => ({
      ...w,
      templates: [
        ...w.templates,
        { id, name: "Untitled template", setup: "\\setuppapersize[A5]\n" },
      ],
    }));
    setTemplateID(id);
  }
  function newPersianTemplate(main: string, emoji: string) {
    const id = uid();
    change((w) => ({
      ...w,
      templates: [
        ...w.templates,
        {
          id,
          name: "Persian book",
          setup: persianPreset(main, emoji),
          assets: [...new Set([main, ...(emoji ? [emoji] : [])])],
        },
      ],
    }));
    setTemplateID(id);
  }
  function newSkill() {
    const id = uid();
    change((w) => ({
      ...w,
      skills: [
        ...w.skills,
        { id, name: "Untitled skill", scope: "General", instructions: "" },
      ],
    }));
    setSkillID(id);
  }
  const book = workspace?.books.find((b) => b.id === bookID);
  const template = workspace?.templates.find((t) => t.id === templateID);
  const skill = workspace?.skills.find((s) => s.id === skillID);
  const result = results[bookID];
  const wordCount = (
    book?.mode === "structured" ? words(book.document) : book?.body || ""
  )
    .trim()
    .split(/\s+/u)
    .filter(Boolean).length;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">C</span>
          <span>
            ConTeXt <b>Lab</b>
          </span>
        </a>
        <span className="top-caption">{m.tagline}</span>
        <div className="top-actions">
          <span className="save-status" role="status">
            {saving
              ? m.saving
              : dirty
                ? m.unsaved
                : workspace
                  ? m.saved
                  : m.loading}
          </span>
          <button
            className="button secondary"
            onClick={saveAction}
            disabled={!workspace || saving}
          >
            {m.save}
          </button>
          <button
            className="button primary"
            onClick={() => void buildPDF()}
            disabled={!book || building || saving}
          >
            {building ? m.building : m.build}
          </button>
        </div>
      </header>
      <div className="shell">
        <aside className="sidebar">
          <div className="sidebar-label">{m.workspace}</div>
          <nav aria-label="Workspace">
            {(
              [
                {
                  id: "writing",
                  icon: "▤",
                  title: m.writing,
                  subtitle: m.writingSubtitle,
                },
                {
                  id: "templates",
                  icon: "◇",
                  title: m.templates,
                  subtitle: m.templatesSubtitle,
                },
                {
                  id: "skills",
                  icon: "✳",
                  title: m.skills,
                  subtitle: m.skillsSubtitle,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                className={`nav-item${section === item.id ? " active" : ""}`}
                onClick={() => setSection(item.id)}
              >
                <span>{item.icon}</span>
                {item.title}
                <small>{item.subtitle}</small>
              </button>
            ))}
          </nav>
          <div className="sidebar-note">
            <div className="note-icon">✦</div>
            <strong>Made for your ideas</strong>
            <p>
              Keep your words separate from the design. Bring them together when
              you build.
            </p>
          </div>
          <div className="sidebar-footer">
            ConTeXt Lab <span>GO + TYPESCRIPT</span>
          </div>
        </aside>
        <main className="main">
          <div className="main-inner">
            {loadError && (
              <div className="notice" role="alert">
                Cannot load the workspace: {loadError}
              </div>
            )}
            {workspace && section === "writing" && book && (
              <section>
                <Heading
                  eyebrow="YOUR WRITING SPACE"
                  title={m.desk}
                  description={m.deskDescription}
                  action={
                    <div className="action-group">
                      <button
                        className="button secondary"
                        disabled={exporting || saving}
                        onClick={() => void exportProject()}
                      >
                        {exporting ? "Exporting…" : "Export project"}
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => newBook("source")}
                      >
                        {m.newSourceBook}
                      </button>
                      <button
                        className="button primary"
                        onClick={() => newBook("structured")}
                      >
                        {m.newBook}
                      </button>
                    </div>
                  }
                />
                <div className="workspace-grid">
                  <aside className="panel collection">
                    <div className="panel-head">
                      <div>
                        <span className="eyebrow">COLLECTION</span>
                        <h2>Books</h2>
                      </div>
                      <span className="counter">{workspace.books.length}</span>
                    </div>
                    <div className="book-list">
                      {workspace.books.map((b) => (
                        <Item
                          key={b.id}
                          title={b.title}
                          subtitle={
                            b.mode === "structured"
                              ? "Writing document"
                              : "ConTeXt source"
                          }
                          active={b.id === bookID}
                          icon="▤"
                          onClick={() => {
                            setBookID(b.id);
                            setTab("write");
                          }}
                        />
                      ))}
                    </div>
                  </aside>
                  <div className="editor-column">
                    <div className="panel editor-panel">
                      <div className="editor-heading">
                        <div>
                          <span className="eyebrow">CURRENT BOOK</span>
                          <input
                            aria-label="Book title"
                            className="title-input"
                            dir="auto"
                            value={book.title}
                            onChange={(event) =>
                              editBook({ title: event.target.value })
                            }
                          />
                        </div>
                        <label className="template-select">
                          Template
                          <select
                            aria-label="Book template"
                            value={book.template_id}
                            onChange={(event) =>
                              editBook({ template_id: event.target.value })
                            }
                          >
                            {workspace.templates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name || m.untitled}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div
                        className="tabs"
                        role="group"
                        aria-label="Writing views"
                      >
                        <button
                          className={`tab${tab === "write" ? " active" : ""}`}
                          onClick={() => setTab("write")}
                        >
                          {book.mode === "source" ? m.editSource : m.write}
                        </button>
                        <button
                          className={`tab${tab === "source" ? " active" : ""}`}
                          disabled={sourceLoading || saving}
                          onClick={() => void showSource()}
                        >
                          {m.generated}
                        </button>
                        <button
                          className={`tab${tab === "references" ? " active" : ""}`}
                          onClick={() => setTab("references")}
                        >
                          Books & sources
                        </button>
                        <button
                          className={`tab${tab === "media" ? " active" : ""}`}
                          onClick={() => setTab("media")}
                        >
                          Files & media
                        </button>
                      </div>
                      <div hidden={tab !== "write"}>
                        {book.mode === "structured" ? (
                          <WritingEditor
                            key={bookID}
                            ref={writer}
                            value={book.document!}
                            onChange={(document) => editBook({ document })}
                          />
                        ) : (
                          <SourceEditor
                            key={bookID}
                            ref={rawEditor}
                            label="ConTeXt content"
                            value={book.body}
                            onChange={(body) => editBook({ body })}
                          />
                        )}
                      </div>
                      {tab === "source" && (
                        <>
                          <div className="editor-toolbar">
                            <span>
                              READ-ONLY BUILD SOURCE · SELECT TAB TO REFRESH
                            </span>
                          </div>
                          <SourceEditor
                            key={`generated-${bookID}`}
                            label="Generated ConTeXt"
                            value={sourceLoading ? "Loading source…" : source}
                            readOnly
                          />
                        </>
                      )}
                      {tab === "references" && (
                        <ReferencesPanel
                          references={book.references || []}
                          onChange={(references) => editBook({ references })}
                          onInsert={insertCitation}
                          canInsert={book.mode === "structured"}
                        />
                      )}
                      {tab === "media" && (
                        <MediaPanel
                          assets={assets.filter((a) =>
                            a.media_type.startsWith("image/"),
                          )}
                          onUpload={uploadImage}
                          onInsert={insertFigure}
                          onError={setToast}
                        />
                      )}
                      <div className="editor-footer">
                        <span>
                          {book.mode === "structured"
                            ? "Your words are independent of the template design."
                            : "Raw content only. The template provides setup and the document wrapper."}
                        </span>
                        <span>{wordCount} words</span>
                      </div>
                    </div>
                    <div
                      className={`build-message${result && !result.success ? " error" : ""}`}
                      role="status"
                    >
                      {building
                        ? "Building the saved document…"
                        : result?.message ||
                          "Build your book to see the finished PDF."}
                    </div>
                    {!!result?.diagnostics?.length && (
                      <ul className="diagnostics">
                        {result.diagnostics.map((d, i) => (
                          <li key={i}>
                            <strong>
                              {d.file}:{d.line}
                            </strong>{" "}
                            {d.message}
                          </li>
                        ))}
                      </ul>
                    )}
                    {result?.log && (
                      <details open={!result.success}>
                        <summary>Build log</summary>
                        <pre>{result.log}</pre>
                      </details>
                    )}
                  </div>
                  <aside className="panel preview-panel">
                    <div className="panel-head preview-head">
                      <div>
                        <span className="eyebrow">THE FINISHED PAGE</span>
                        <h2>PDF preview</h2>
                      </div>
                      <span className="preview-dot" />
                    </div>
                    {result?.pdf_url ? (
                      <iframe title="PDF preview" src={result.pdf_url} />
                    ) : (
                      <div className="preview-empty">
                        <div className="paper-icon">▤</div>
                        <h3>A little room to imagine</h3>
                        <p>Build your book to see the finished PDF here.</p>
                      </div>
                    )}
                  </aside>
                </div>
              </section>
            )}
            {workspace && section === "templates" && template && (
              <section>
                <Heading
                  eyebrow="MAKE IT YOURS"
                  title={m.templates}
                  description={m.designDescription}
                  action={
                    <button className="button secondary" onClick={newTemplate}>
                      {m.newTemplate}
                    </button>
                  }
                />
                <div className="two-column">
                  <aside className="panel collection">
                    <div className="panel-head">
                      <h2>Templates</h2>
                    </div>
                    <div className="book-list">
                      {workspace.templates.map((t) => (
                        <Item
                          key={t.id}
                          title={t.name}
                          subtitle="Design & setup"
                          active={t.id === templateID}
                          icon="◇"
                          onClick={() => setTemplateID(t.id)}
                        />
                      ))}
                    </div>
                  </aside>
                  <div className="panel detail-panel">
                    <span className="eyebrow">TEMPLATE SETUP</span>
                    <input
                      className="title-input"
                      aria-label="Template name"
                      dir="auto"
                      value={template.name}
                      onChange={(event) =>
                        editTemplate({ name: event.target.value })
                      }
                    />
                    <p className="helper">
                      Set up paper, fonts, and reusable ConTeXt commands.
                      Changes affect books using this template after their next
                      build.
                    </p>
                    <FontsPanel
                      key={`fonts-${templateID}`}
                      fonts={assets.filter((a) =>
                        a.media_type.startsWith("font/"),
                      )}
                      attached={template.assets || []}
                      onUpload={uploadImage}
                      onAttach={(assets) => editTemplate({ assets })}
                      onCreate={newPersianTemplate}
                      onError={setToast}
                    />
                    <SourceEditor
                      key={templateID}
                      label="Template setup"
                      value={template.setup}
                      onChange={(setup) => editTemplate({ setup })}
                    />
                  </div>
                </div>
              </section>
            )}
            {workspace && section === "skills" && skill && (
              <section>
                <Heading
                  eyebrow="YOUR AI PLAYBOOK"
                  title={m.skills}
                  description={m.skillDescription}
                  action={
                    <button className="button secondary" onClick={newSkill}>
                      {m.newSkill}
                    </button>
                  }
                />
                <div className="notice">
                  <strong>AI connections are not available yet.</strong> You can
                  create and edit instructions; they are not sent to a model.
                </div>
                <div className="two-column">
                  <aside className="panel collection">
                    <div className="panel-head">
                      <h2>Skill library</h2>
                    </div>
                    <div className="book-list">
                      {workspace.skills.map((s) => (
                        <Item
                          key={s.id}
                          title={s.name}
                          subtitle={s.scope}
                          active={s.id === skillID}
                          icon="✳"
                          onClick={() => setSkillID(s.id)}
                        />
                      ))}
                    </div>
                  </aside>
                  <div className="panel detail-panel">
                    <span className="eyebrow">SKILL</span>
                    <input
                      className="title-input"
                      aria-label="Skill name"
                      dir="auto"
                      value={skill.name}
                      onChange={(event) =>
                        editSkill({ name: event.target.value })
                      }
                    />
                    <label className="field-label" htmlFor="skill-scope">
                      SCOPE
                    </label>
                    <input
                      id="skill-scope"
                      className="text-input"
                      value={skill.scope}
                      dir="auto"
                      onChange={(event) =>
                        editSkill({ scope: event.target.value })
                      }
                    />
                    <label className="field-label" htmlFor="skill-instructions">
                      INSTRUCTIONS
                    </label>
                    <textarea
                      id="skill-instructions"
                      className="code-area"
                      dir="auto"
                      value={skill.instructions}
                      onChange={(event) =>
                        editSkill({ instructions: event.target.value })
                      }
                    />
                  </div>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}
    </>
  );
}
