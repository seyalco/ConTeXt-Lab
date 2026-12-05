import { BuildLab, type BuildTarget } from "./BuildLab";
import { StartGuide } from "./StartGuide";
import { ProjectsPanel } from "./ProjectsPanel";
import { apiURL } from "./api";
import type { SessionStatus } from "./LoginScreen";
import { useEffect, useRef, useState } from "react";
import { WritingNavigation } from "./WritingNavigation";
import {
  defaultWritingLevels,
  outlinePages,
  branchEnd,
  moveBranch,
  siblingIndex,
} from "./writingOutline";
import { ComponentLibrary } from "./ComponentLibrary";
import { defaultGeneralComponents } from "./generalComponents";
import { useTheme } from "./useTheme";
import { json, payload, request } from "./api";
import {
  SourceEditor,
  WritingEditor,
  type WritingHandle,
  type SourceHandle,
} from "./editors";
import {
  ActiveTags,
  TagManager,
  StageTags,
  FileVersions,
  stageFile,
  type FileSelection,
} from "./Tags";
import { AssetFolders } from "./AssetFolders";
import { FontsPanel } from "./FontsPanel";
import { MediaPanel } from "./MediaPanel";
import { ReferencesPanel } from "./ReferencesPanel";
import { ProjectFiles } from "./ProjectFiles";
import {
  AuthorPanel,
  CoverPanel,
  CoverDraft,
  OutputsPanel,
  ComponentsPanel,
} from "./StagePanels";
import { LanguagesPanel, TemplateResources } from "./TemplatePanels";
import { persianPreset } from "./persianPreset";
import { useWorkspace } from "./useWorkspace";
import {
  emptyDocument,
  type Asset,
  type Book,
  type Entry,
  type BuildResult,
  type ProjectFile,
  type Section,
  type SetupFiles,
  type Step,
  type Template,
  type Skill,
} from "./types";
const stages: Record<Step, { title: string; description: string }> = {
  components: {
    title: "Components",
    description: "General and custom building blocks",
  },
  author: { title: "Author fields", description: "Defaults for book metadata" },
  cover: {
    title: "Cover design",
    description: "Cover defaults and presentation",
  },
  references: { title: "Reference commands", description: "Citation behavior" },
  media: {
    title: "Template resources",
    description: "Files used by the design",
  },
  fonts: { title: "Fonts", description: "Typography and emoji" },
  layout: { title: "Page sizes", description: "Output profiles" },
  languages: {
    title: "Languages",
    description: "Available writing entry points",
  },
  symbols: { title: "Symbols", description: "Reusable symbols" },
  formulas: { title: "Formulas", description: "Reusable mathematical blocks" },
  metapost: { title: "MetaPost figures", description: "Reusable drawings" },
};
type Mode = "writing" | "template" | "project" | "skills" | "assets" | "build";
type WritingTab = "pages" | "references" | "media" | "details" | "fonts";
const uid = () => crypto.randomUUID();
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const emptyCover = () => ({
  enabled: false,
  title: "",
  subtitle: "",
  author: "",
  date: "",
});
export function App() {
  const { theme, toggleTheme } = useTheme();
  const [toast, setToast] = useState("");
  // Populated only when the server requires sign-in; on a local install the
  // status call reports required:false and no sign-out control is shown.
  const [session, setSession] = useState<SessionStatus>();
  const [folderID, setFolderID] = useState("*");
  const [stageSelections, setStageSelections] = useState<
    Record<string, FileSelection>
  >({});
  const [showTagManager, setShowTagManager] = useState(false);
  const [newLanguage, setNewLanguage] = useState(false);
  const [languageName, setLanguageName] = useState("");
  const [languageCode, setLanguageCode] = useState("");
  const ws = useWorkspace(setToast);
  const [mode, setMode] = useState<Mode>("writing");
  const [buildTarget, setBuildTarget] = useState<BuildTarget>("book");
  const [tab, setTab] = useState<WritingTab>("pages");
  const [bookID, setBookID] = useState(""),
    [sectionID, setSectionID] = useState(""),
    [stage, setStage] = useState<Step>("layout");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [building, setBuilding] = useState(false),
    [exporting, setExporting] = useState(false);
  const [results, setResults] = useState<
    Record<string, BuildResult & { message: string }>
  >({});
  const [files, setFiles] = useState<ProjectFile[]>([]),
    [filesBusy, setFilesBusy] = useState(false);
  const [setupTab, setSetupTab] = useState<keyof SetupFiles>("components");
  const writer = useRef<WritingHandle>(null),
    raw = useRef<SourceHandle>(null);
  const book =
    ws.value?.books.find((b) => b.id === bookID) || ws.value?.books[0];
  const entry =
    book?.entries.find((e) => e.id === book.entry_id) || book?.entries[0];
  const section =
    entry?.sections.find((s) => s.id === sectionID) || entry?.sections[0];
  const writingLevels = book?.writing_levels?.length
    ? book.writing_levels
    : defaultWritingLevels();
  const outline = outlinePages(entry?.sections || [], writingLevels.length);
  const currentOutline = outline.find((p) => p.page.id === section?.id);
  const template = ws.value?.templates.find((t) => t.id === book?.template_id);
  const fileSelection = stageSelections[stage] || {
    file: stageFile[stage],
    version: "",
  };
  const nativeFile = fileSelection.file === stageFile[stage];
  const showNative =
    nativeFile &&
    !template?.file_variants?.[stageFile[stage]]?.some(
      (v) => v.id === fileSelection.version,
    );
  const folderAssets = assets.filter(
    (a) =>
      folderID === "*" || (template?.asset_folders?.[a.id] || "") === folderID,
  );
  useEffect(() => {
    setStageSelections({});
    setFolderID("*");
  }, [template?.id]);
  const target =
    mode === "build" ? buildTarget : mode === "template" && stage === "cover"
      ? "template-cover"
      : mode === "writing" && tab === "details"
        ? "cover"
        : "book";
  const tagsKey = JSON.stringify(
    Object.fromEntries(
      Object.entries(book?.tags || {}).sort(([a], [b]) => a.localeCompare(b)),
    ),
  );
  const key = book
    ? `${book.id}:${book.entry_id}:${book.output_id}:${tagsKey}:${target}`
    : "";
  const result = results[key];
  useEffect(() => {
    void json<Asset[]>("/api/assets")
      .then(setAssets)
      .catch((e) => setToast(errorText(e)));
  }, []);
  useEffect(() => {
    void json<SessionStatus>("/api/auth/session")
      .then(setSession)
      .catch(() => setSession(undefined));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 7000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (
      template &&
      !template.workflow.includes(stage) &&
      template.workflow.length
    )
      setStage(template.workflow[0]);
  }, [template?.id, template?.workflow, stage]);
  function editBook(patch: Partial<Book>) {
    if (book)
      ws.change((w) => ({
        ...w,
        books: w.books.map((b) => (b.id === book.id ? { ...b, ...patch } : b)),
      }));
  }
  function editEntry(patch: Partial<Entry>) {
    if (book && entry)
      editBook({
        entries: book.entries.map((e) =>
          e.id === entry.id ? { ...e, ...patch } : e,
        ),
      });
  }
  function editSection(patch: Partial<Section>) {
    if (entry && section)
      editEntry({
        sections: entry.sections.map((s) =>
          s.id === section.id
            ? { ...s, level: currentOutline?.depth || 1, ...patch }
            : s,
        ),
      });
  }
  function editTemplate(patch: Partial<Template>) {
    if (template)
      ws.change((w) => ({
        ...w,
        templates: w.templates.map((t) =>
          t.id === template.id ? { ...t, ...patch } : t,
        ),
      }));
  }
  function setSetup(key: keyof SetupFiles, value: string) {
    if (template)
      editTemplate({ setups: { ...template.setups, [key]: value } });
  }
  function chooseEntry(id: string) {
    editBook({ entry_id: id });
    setSectionID("");
    setTab(mode === "assets" ? "media" : "pages");
  }
  function newBook() {
    if (!template) return;
    const l = template.languages[0],
      id = uid(),
      page = uid();
    ws.change((w) => ({
      ...w,
      books: [
        ...w.books,
        {
          id,
          title: "Untitled book",
          template_id: template.id,
          entry_id: l.id,
          entries: [
            {
              id: l.id,
              name: l.name,
              language_id: l.id,
              sections: [
                {
                  id: page,
                  title: "Opening page",
                  kind: "chapter",
                  format: "structured",
                  document: emptyDocument(),
                },
              ],
              cover: structuredClone(template.cover_defaults || emptyCover()),
            },
          ],
          author: structuredClone(
            template.author_defaults || {
              name: "",
              organization: "",
              email: "",
            },
          ),
          output_id: template.outputs[0].id,
          references: [],
        },
      ],
    }));
    setBookID(id);
    setSectionID(page);
    setMode("writing");
    setTab("pages");
  }
  function addEntry(languageID: string) {
    if (!book || !template) return;
    const l = template.languages.find((l) => l.id === languageID);
    if (!l) return;
    const page = uid();
    editBook({
      entries: [
        ...book.entries,
        {
          id: l.id,
          name: l.name,
          language_id: l.id,
          sections: [
            {
              id: page,
              title: "Opening page",
              kind: "chapter",
              format: "structured",
              document: emptyDocument(),
            },
          ],
          cover: structuredClone(template.cover_defaults || emptyCover()),
        },
      ],
      entry_id: l.id,
    });
    setSectionID(page);
    setTab(mode === "assets" ? "media" : "pages");
  }
  function createWritingLanguage() {
    if (!book || !template) return;
    const code = languageCode.trim();
    if (!/^[a-zA-Z-]{2,32}$/.test(code) || !languageName.trim()) {
      setToast("Enter a language name and a code such as fa or en.");
      return;
    }
    if (
      template.languages.some(
        (l) => l.code.toLowerCase() === code.toLowerCase(),
      )
    ) {
      setToast(
        "This language already exists. Select it from Writing language.",
      );
      return;
    }
    let id = code;
    while (template.languages.some((l) => l.id === id))
      id = code + "-" + uid().slice(0, 6);
    const page = uid();
    const language = {
      id,
      name: languageName.trim(),
      code,
      direction: "" as const,
      typography: "",
    };
    const added: Entry = {
      id,
      name: language.name,
      language_id: id,
      sections: [
        {
          id: page,
          title: "Opening page",
          kind: "chapter",
          format: "structured",
          document: emptyDocument(),
        },
      ],
      cover: structuredClone(template.cover_defaults || emptyCover()),
    };
    ws.change((w) => ({
      ...w,
      templates: w.templates.map((t) =>
        t.id === template.id
          ? { ...t, languages: [...t.languages, language] }
          : t,
      ),
      books: w.books.map((b) =>
        b.id === book.id
          ? { ...b, entries: [...b.entries, added], entry_id: id }
          : b,
      ),
    }));
    setSectionID(page);
    setTab("pages");
    setNewLanguage(false);
    setLanguageName("");
    setLanguageCode("");
  }
  function addPage(depth = 1, parent = "") {
    if (!entry || entry.sections.length >= 200) return;
    const id = uid();
    const pages = outline.map((p) => ({ ...p.page, level: p.depth }));
    const parentIndex = outline.findIndex((p) => p.page.id === parent);
    if (
      depth > 1 &&
      (parentIndex < 0 || outline[parentIndex].depth !== depth - 1)
    )
      return;
    const index = depth === 1 ? pages.length : branchEnd(outline, parentIndex);
    pages.splice(index, 0, {
      id,
      title: "Untitled page",
      level: depth,
      kind:
        depth === 1
          ? "chapter"
          : depth === 2
            ? "section"
            : depth === 3
              ? "subsection"
              : "text",
      format: "structured",
      document: emptyDocument(),
    });
    editEntry({ sections: pages });
    setSectionID(id);
    setTab("pages");
  }
  function movePage(index: number, delta: number) {
    if (entry)
      editEntry({
        sections: moveBranch(
          entry.sections,
          writingLevels.length,
          index,
          delta,
        ),
      });
  }
  function setPageLevel(depth: number) {
    if (!entry || !currentOutline) return;
    const index = outline.indexOf(currentOutline),
      end = branchEnd(outline, index);
    const delta = depth - currentOutline.depth;
    const pages = outline.map((p, i) => ({
      ...p.page,
      level:
        i >= index && i < end
          ? Math.min(writingLevels.length, p.depth + delta)
          : p.depth,
    }));
    editEntry({
      sections: outlinePages(pages, writingLevels.length).map((p) => ({
        ...p.page,
        level: p.depth,
      })),
    });
  }
  function moveStage(index: number, delta: number) {
    if (!template) return;
    const workflow = [...template.workflow],
      next = index + delta;
    if (next < 0 || next >= workflow.length) return;
    [workflow[index], workflow[next]] = [workflow[next], workflow[index]];
    editTemplate({ workflow });
  }
  function openComponents() {
    if (!template) return;
    setMode("template");
    setStage("components");
    setStageSelections((old) => ({
      ...old,
      components: { file: "components", version: "" },
    }));
    if (!template.workflow.includes("components"))
      editTemplate({ workflow: [...template.workflow, "components"] });
  }
  function hideStage(s: Step) {
    if (template)
      editTemplate({ workflow: template.workflow.filter((x) => x !== s) });
  }
  async function upload(file: File) {
    if (file.size > 5 * 1024 * 1024)
      throw new Error("Choose a file smaller than 5 MiB.");
    const form = new FormData();
    form.append("file", file);
    const a = await json<Asset>("/api/assets", { method: "POST", body: form });
    setAssets((old) => [...old, a]);
    if (mode === "assets" && folderID && folderID !== "*")
      editTemplate({
        asset_folders: { ...template?.asset_folders, [a.id]: folderID },
      });
  }
  function duplicateTemplate() {
    if (!template || !book) return;
    const id = uid();
    ws.change((w) => ({
      ...w,
      templates: [
        ...w.templates,
        { ...structuredClone(template), id, name: "Untitled template" },
      ],
      books: w.books.map((b) =>
        b.id === book.id ? { ...b, template_id: id } : b,
      ),
    }));
  }
  function createBlankTemplate() {
    const id = uid(), bookID = uid(), pageID = uid();
    const design: Template = {
      id, name: "Untitled template", workflow: ["languages", "layout", "fonts", "cover", "components"],
      languages: [{ id: "en", name: "English", code: "en", direction: "ltr", typography: "" }],
      outputs: [{ id: "reading", name: "Reading copy", paper_size: "A5", layout: "" }],
      setups: { layout: "\\setupwhitespace[medium]\n", typography: "\\setupbodyfont[modern,11pt]\n", components: "", cover: "", references: "" },
      general_components: defaultGeneralComponents(), components: [], assets: [],
      author_defaults: { name: "", organization: "", email: "" }, cover_defaults: emptyCover(),
    };
    const draft: Book = {
      id: bookID, title: "Untitled book", template_id: id, entry_id: "en", output_id: "reading",
      author: { name: "", organization: "", email: "" },
      entries: [{ id: "en", name: "English", language_id: "en", cover: emptyCover(), sections: [{ id: pageID, title: "Opening page", kind: "chapter", format: "structured", document: emptyDocument() }] }],
    };
    ws.change(w => ({ ...w, templates: [...w.templates, design], books: [...w.books, draft] }));
    setBookID(bookID); setSectionID(pageID); setMode("template"); setStage("layout");
  }
  function bindTemplate(id: string) {
    if (!book || !ws.value) return;
    const t = ws.value.templates.find((t) => t.id === id);
    if (!t) return;
    const langs = new Set(t.languages.map((l) => l.id));
    const commands = new Set((t.components || []).map((c) => c.id));
    const valid = (n: Section["document"]): boolean =>
      !n ||
      ((!["component", "component_text"].includes(n.type) ||
        commands.has(n.attrs?.component_id || "")) &&
        (n.content || []).every(valid));
    if (
      book.entries.some(
        (e) =>
          !langs.has(e.language_id) ||
          e.sections.some((s) => !valid(s.document)),
      )
    ) {
      setToast(
        "Migrate language bindings and reusable blocks before switching to this template.",
      );
      return;
    }
    editBook({ template_id: id, output_id: t.outputs[0].id, tags: {} });
  }
  function newPersian(main: string, emoji: string) {
    if (!template || !book) return;
    const id = uid();
    const fa = {
      id: template.languages.find((l) => l.code === "fa")?.id || "fa",
      name: "فارسی",
      code: "fa",
      direction: "rtl" as const,
      typography: persianPreset(main, emoji),
    };
    const languages = [...template.languages.filter((l) => l.id !== fa.id), fa];
    ws.change((w) => ({
      ...w,
      templates: [
        ...w.templates,
        {
          ...structuredClone(template),
          id,
          name: "Persian + multilingual book",
          assets: [
            ...new Set([
              ...(template.assets || []),
              main,
              ...(emoji ? [emoji] : []),
            ]),
          ],
          languages,
        },
      ],
      books: w.books.map((b) =>
        b.id === book.id ? { ...b, template_id: id } : b,
      ),
    }));
  }
  function insertFigure(a: Asset, caption: string, width: number) {
    setMode("writing");
    setTab("pages");
    requestAnimationFrame(() => {
      if (section?.format === "structured")
        writer.current?.insertFigure(a.id, caption, width);
      else {
        const safe = caption.replace(
          /[\\{}%#_$&^~]/g,
          (c) =>
            ({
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
            })[c]!,
        );
        editBook({ images: [...new Set([...(book?.images || []), a.id])] });
        raw.current?.insert(
          `\n\\placefigure[here]{${safe}}{\\externalfigure[sources/images/${a.id}][width=${width / 100}\\textwidth]}\n`,
        );
      }
    });
  }
  function insertCitation(id: string) {
    if (section?.format !== "structured") {
      setToast("Select a structured page for citation insertion.");
      return;
    }
    setMode("writing");
    setTab("pages");
    requestAnimationFrame(() => writer.current?.insertCitation(id));
  }
  async function buildPDF() {
    if (!book) return;
    const savedKey = key,
      id = book.id,
      output = book.output_id,
      language = book.entry_id,
      buildTarget = target;
    setBuilding(true);
    try {
      const snapshot = await ws.save(),
        stamp = ws.count.current;
      const r = await json<BuildResult>(
        "/api/build",
        payload("POST", {
          book_id: id,
          revision: snapshot.revision,
          output_id: output,
          entry_id: language,
          target: buildTarget,
        }),
      );
      setResults((old) => ({
        ...old,
        [savedKey]: {
          ...r,
          pdf_url:
            (r.pdf_url ? apiURL(r.pdf_url) + "&_build=" + Date.now() : null) ||
            old[savedKey]?.pdf_url ||
            null,
          message: r.success
            ? stamp === ws.count.current
              ? "PDF is ready."
              : "This PDF reflects an earlier revision. Build again for current edits."
            : old[savedKey]?.pdf_url ? "Build failed. The previous PDF is retained." : "Build failed. Check the log below.",
        },
      }));
    } catch (e) {
      setResults((old) => ({
        ...old,
        [savedKey]: {
          success: false,
          log: "",
          pdf_url: old[savedKey]?.pdf_url || null,
          message: errorText(e),
        },
      }));
    } finally {
      setBuilding(false);
    }
  }
  async function exportProject() {
    if (!book) return;
    setExporting(true);
    try {
      const snapshot = await ws.save(),
        r = await request(
          `/api/export/${book.id}?revision=${snapshot.revision}`,
        ),
        url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "context-lab-project.zip";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setToast(errorText(e));
    } finally {
      setExporting(false);
    }
  }
  async function refreshFiles() {
    if (!book) return;
    setFilesBusy(true);
    try {
      await ws.save();
      setFiles(await json<ProjectFile[]>(`/api/project/${book.id}`));
    } catch (e) {
      setToast(errorText(e));
    } finally {
      setFilesBusy(false);
    }
  }
  useEffect(() => {
    if (mode === "project") void refreshFiles();
  }, [mode, book?.id, book?.entry_id, book?.output_id, tagsKey]);
  useEffect(() => {
    if (!book) return;
    let active = true;
    for (const t of ["book", "cover", "template-cover"]) {
      const k = `${book.id}:${book.entry_id}:${book.output_id}:${tagsKey}:${t}`,
        url = `/api/pdf/${book.id}?target=${t}&output_id=${book.output_id}&entry_id=${book.entry_id}&tags=${encodeURIComponent(tagsKey)}`;
      void fetch(apiURL(url), { method: "HEAD" })
        .then((r) => {
          if (active && r.ok)
            setResults((old) => ({
              ...old,
              [k]: old[k] || {
                success: true,
                log: "",
                pdf_url: apiURL(url),
                message:
                  "Last successful output. Build again for current edits.",
              },
            }));
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [book?.id, book?.entry_id, book?.output_id, tagsKey]);
  function editSkill(id: string, patch: Partial<Skill>) {
    ws.change((w) => ({
      ...w,
      skills: w.skills.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }
  function preview(templateCover = false) {
    const cover = templateCover ? template?.cover_defaults : entry?.cover,
      author = templateCover ? template?.author_defaults : book?.author;
    return (
      <aside className="panel preview-panel">
        <div className="panel-head preview-head">
          <h2>{target === "book" ? "PDF preview" : "Cover preview"}</h2>
        </div>
        {result?.pdf_url ? (
          <iframe title="PDF preview" src={result.pdf_url} />
        ) : target !== "book" && cover && author && book ? (
          <CoverDraft cover={cover} author={author} title={book.title} />
        ) : (
          <div className="preview-empty">
            <div className="paper-icon">▤</div>
            <h3>Your finished pages</h3>
            <p>Build the selected language and output to see its PDF.</p>
          </div>
        )}
        <p
          className={`build-message${result && !result.success ? " error" : ""}`}
          role="status"
        >
          {building
            ? "Building saved output…"
            : result?.message || "The preview uses a saved project snapshot."}
        </p>
        {!!result?.diagnostics?.length && (
          <ul className="diagnostics">
            {result.diagnostics.map((d, i) => (
              <li key={i}>
                {d.file}:{d.line} {d.message}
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
      </aside>
    );
  }
  const heading =
    mode === "writing"
      ? "Writing desk"
      : mode === "template"
        ? template?.workflow.includes(stage)
          ? stages[stage].title
          : "Template"
        : mode === "build"
          ? "Build lab"
        : mode === "project"
          ? "Project structure"
          : mode === "assets"
            ? "Assets library"
            : "Instructions";
  return (
    <>
      <header className="topbar">
        <a className="brand" href="/">
          <img className="brand-mark" src="/logo.svg" alt="" width="32" height="32" />
          ConTeXt Lab
        </a>
        <div className="top-actions">
          <button
            className="button secondary theme-toggle"
            aria-label="Dark mode"
            aria-pressed={theme === "dark"}
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            onClick={toggleTheme}
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.7 14.2A9 9 0 0 1 9.8 3.3 9 9 0 1 0 20.7 14.2Z" />
              </svg>
            )}
          </button>
          <span className="save-status" role="status">
            {ws.saving
              ? "Saving…"
              : ws.dirty
                ? "Unsaved changes"
                : ws.value
                  ? "All changes saved"
                  : "Loading…"}
          </span>
          {session?.required && (
            <button
              className="button secondary"
              title={
                session.username
                  ? `Signed in as ${session.username}`
                  : "Sign out"
              }
              onClick={() => {
                void json("/api/auth/logout", payload("POST", {}))
                  .catch(() => undefined)
                  .finally(() => window.location.reload());
              }}
            >
              Sign out
            </button>
          )}
          <button
            className="button secondary"
            disabled={!book || ws.saving}
            onClick={() => void ws.save().catch((e) => setToast(errorText(e)))}
          >
            Save changes
          </button>
          {mode !== "build" && <button
            className="button primary"
            disabled={!book || ws.saving || building}
            onClick={() => { setBuildTarget(target); setMode("build"); void buildPDF(); }}
          >
            {building
              ? "Building…"
              : target === "book"
                ? "Build PDF"
                : "Preview cover"}
          </button>}
        </div>
      </header>
      <div className="shell">
        <aside className="sidebar workflow-sidebar">
          <ProjectsPanel
            beforeSwitch={ws.save}
            disabled={!ws.value || ws.saving || building || exporting}
            onError={setToast}
          />
          <label className="sidebar-label">CURRENT BOOK</label>
          <select
            aria-label="Current book"
            className="book-picker"
            value={book?.id || ""}
            onChange={(e) => {
              setBookID(e.target.value);
              setSectionID("");
              setTab(mode === "assets" ? "media" : "pages");
            }}
          >
            {ws.value?.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title || "Untitled"}
              </option>
            ))}
          </select>
          <button
            className="button secondary"
            disabled={!template}
            onClick={newBook}
          >
            + New book
          </button>
          {template && book && (
            <ActiveTags
              template={template}
              book={book}
              onLanguage={(id) => {
                const existing = book.entries.find((e) => e.language_id === id);
                if (existing) chooseEntry(existing.id);
                else addEntry(id);
              }}
              onOutput={(output_id) => editBook({ output_id })}
              onTags={(tags) => editBook({ tags })}
              onManage={() => setShowTagManager(!showTagManager)}
            />
          )}
          <nav className="world-nav" aria-label="Workspace">
            {(
              [
                [
                  "writing",
                  "Writing",
                  "Pages & language entries",
                  "Sections",
                  "▤",
                ],
                [
                  "template",
                  "Template",
                  "Design & output sizes",
                  "Setups",
                  "◇",
                ],
                ["assets", "Assets", "Images, fonts & sources", "Sources", "▧"],
                ["build", "Build", "Compile, inspect & download", "Outputs", "▣"],
              ] as const
            ).map(([id, title, description, folder, icon]) => (
              <button
                key={id}
                className={mode === id ? "active" : ""}
                aria-current={mode === id ? "page" : undefined}
                onClick={() => {
                  setMode(id);
                  if (id === "assets") setTab("media");
                  if (
                    id === "writing" &&
                    (tab === "media" || tab === "references" || tab === "fonts")
                  )
                    setTab("pages");
                }}
              >
                <span className="world-icon" aria-hidden="true">
                  {id === "build" ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13h8m-4-4v8"/></svg> : icon}
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <code>{folder}</code>
              </button>
            ))}
          </nav>
          {mode === "template" && template ? (
            <div className="world-note">
              <strong>{template.name}</strong>
              <p>
                Design the shared template above. Every language uses its
                commands and resources.
              </p>
            </div>
          ) : (
            mode === "writing" &&
            book && (
              <>
                <div className="sidebar-label workflow-label">YOUR PAGES</div>
                <nav aria-label="Language pages">
                  {book.entries.map((e) => (
                    <div
                      className="entry-group"
                      key={e.id}
                      hidden={e.id !== entry?.id}
                    >
                      {e.id === entry?.id && (
                        <div className="sidebar-label">{e.name} · PAGES</div>
                      )}
                      {e.id === entry?.id &&
                        e.sections.map((s, i) => (
                          <div className="section-row" key={s.id}>
                            <button
                              className={`item${section?.id === s.id ? " active" : ""}`}
                              onClick={() => {
                                setSectionID(s.id);
                                setTab("pages");
                                setMode("writing");
                              }}
                            >
                              <span className="item-icon">
                                {outline[i]?.number || i + 1}
                              </span>
                              <span className="item-text">
                                <strong dir="auto">
                                  {s.title || "Untitled page"}
                                </strong>
                              </span>
                            </button>
                            <div className="step-tools">
                              <button
                                aria-label={`Move page ${i + 1} up`}
                                disabled={siblingIndex(outline, i, -1) < 0}
                                onClick={() => movePage(i, -1)}
                              >
                                ↑
                              </button>
                              <button
                                aria-label={`Move page ${i + 1} down`}
                                disabled={siblingIndex(outline, i, 1) < 0}
                                onClick={() => movePage(i, 1)}
                              >
                                ↓
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  ))}
                </nav>
                <button className="button secondary" onClick={() => addPage()}>
                  + New page
                </button>
                <label className="add-step-label">
                  Add language entry
                  <select
                    aria-label="Add language entry"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addEntry(e.target.value);
                    }}
                  >
                    <option value="">Choose template language…</option>
                    {template?.languages
                      .filter(
                        (l) =>
                          !book.entries.some((e) => e.language_id === l.id),
                      )
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )
          )}
          <div className="workspace-links">
            <button
              className={mode === "project" ? "active" : ""}
              onClick={() => setMode("project")}
            >
              Project structure
            </button>
            <button
              className={mode === "skills" ? "active" : ""}
              onClick={() => setMode("skills")}
            >
              Instructions
            </button>
          </div>
        </aside>
        <main className="main">
          <div className="main-inner">
            {book && template && <StartGuide
              onWrite={() => { setMode("writing"); setTab("pages"); }}
              onDesign={() => { setMode("template"); setStage("fonts"); }}
              onTags={() => { setShowTagManager(true); }}
              onOutput={() => { setBuildTarget("book"); setMode("build"); }}
            />}
            {showTagManager && template && (
              <TagManager
                template={template}
                books={ws.value?.books || []}
                onChange={editTemplate}
                onClose={() => setShowTagManager(false)}
              />
            )}
            {ws.loadError && (
              <div className="notice" role="alert">
                {ws.loadError}
              </div>
            )}
            {book && entry && section && template && (
              <>
                <div className="page-head">
                  <div>
                    <div className="eyebrow">
                      {mode === "template" ? "TEMPLATE DESIGN" : mode === "build" ? "OUTPUT WORKSPACE" : "YOUR WRITING SPACE"}
                    </div>
                    <h1>
                      {heading}
                      <span className="period">.</span>
                    </h1>
                    <p>
                      {mode === "writing"
                        ? "Create and order pages in each language. Choose a template to give them a shared design."
                        : mode === "template"
                          ? "Build the template here. Its definitions become available in the text-maker."
                          : mode === "assets"
                            ? "Collect the images, fonts and references used by your book and template."
                            : mode === "build"
                              ? "Choose a document variant, check your compiler and inspect the result."
                            : mode === "project"
                              ? "Shared setups and resources; explicit section/en and section/fa content."
                              : "Reusable instructions for future AI workflows."}
                    </p>
                  </div>
                  <div className="action-group">
                    {mode !== "build" && <select
                      aria-label="Current output"
                      className="text-input"
                      value={book.output_id}
                      onChange={(e) => editBook({ output_id: e.target.value })}
                    >
                      {template.outputs.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>}
                    <button
                      className="button secondary"
                      disabled={exporting || ws.saving}
                      onClick={() => void exportProject()}
                    >
                      {exporting ? "Exporting…" : "Export project"}
                    </button>
                  </div>
                </div>
                <section hidden={mode !== "writing" && mode !== "assets"}>
                  {mode === "writing" && (
                    <div className="writing-language-picker">
                      <label>
                        Writing language
                        <select
                          aria-label="Writing language"
                          value={entry.language_id}
                          onChange={(e) => {
                            const existing = book.entries.find(
                              (v) => v.language_id === e.target.value,
                            );
                            if (existing) chooseEntry(existing.id);
                            else addEntry(e.target.value);
                          }}
                        >
                          {template.languages.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({l.code || l.id})
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="button secondary"
                        onClick={() => setNewLanguage(!newLanguage)}
                      >
                        Add writing language
                      </button>
                      {newLanguage && (
                        <div className="language-create">
                          <label>
                            Language name
                            <input
                              aria-label="New writing language name"
                              value={languageName}
                              onChange={(e) => setLanguageName(e.target.value)}
                            />
                          </label>
                          <label>
                            Language code
                            <input
                              aria-label="New writing language code"
                              placeholder="fa"
                              value={languageCode}
                              onChange={(e) => setLanguageCode(e.target.value)}
                            />
                          </label>
                          <p className="helper">Direction is bound in Template → Languages using the shared LTR or RTL setup.</p>
                          <button
                            className="button primary"
                            onClick={createWritingLanguage}
                          >
                            Create language & start writing
                          </button>
                        </div>
                      )}
                      <div
                        className="language-tabs tabs"
                        role="group"
                        aria-label="Writing languages"
                      >
                        {book.entries.map((e) => (
                          <button
                            key={e.id}
                            className={`tab entry-name${entry.id === e.id ? " active" : ""}`}
                            aria-pressed={entry.id === e.id}
                            onClick={() => chooseEntry(e.id)}
                          >
                            {e.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {mode === "writing" && (
                    <WritingNavigation
                      key={book.id}
                      levels={writingLevels}
                      pages={entry.sections}
                      selected={section.id}
                      onSelect={(id) => {
                        setSectionID(id);
                        setTab("pages");
                      }}
                      onAdd={addPage}
                      onLevels={(levels) => {
                        editBook({
                          writing_levels: levels,
                          entries: book.entries.map((e) => ({
                            ...e,
                            sections: outlinePages(
                              e.sections,
                              levels.length,
                            ).map((p) => ({ ...p.page, level: p.depth })),
                          })),
                        });
                      }}
                    />
                  )}
                  <div
                    className="tabs writing-tabs"
                    role="group"
                    aria-label="Writing views"
                  >
                    {(mode === "assets"
                      ? (["media", "fonts", "references"] as const)
                      : (["pages", "details"] as const)
                    ).map((t) => (
                      <button
                        className={`tab${tab === t ? " active" : ""}`}
                        key={t}
                        onClick={() => setTab(t)}
                      >
                        {t === "pages"
                          ? "Text-maker"
                          : t === "references"
                            ? "Books & sources"
                            : t === "media"
                              ? "Files & media"
                              : t === "fonts"
                                ? "Fonts"
                                : "Book & cover details"}
                      </button>
                    ))}
                  </div>
                  {mode === "assets" && tab !== "references" && (
                    <AssetFolders
                      template={template}
                      assets={assets}
                      selected={folderID}
                      onSelect={setFolderID}
                      onChange={editTemplate}
                    />
                  )}
                  <div hidden={tab !== "pages"} className="writing-desk-grid">
                    <div className="panel editor-panel">
                      <div className="editor-heading">
                        <div>
                          <span className="eyebrow">
                            {entry.name} · PAGE CONTENT
                          </span>
                          <input
                            className="title-input"
                            aria-label="Page title"
                            dir="auto"
                            value={section.title}
                            onChange={(e) =>
                              editSection({ title: e.target.value })
                            }
                          />
                        </div>
                        <div className="page-position">
                          <label>
                            Navigation level
                            <select
                              aria-label="Page navigation level"
                              value={currentOutline?.depth || 1}
                              onChange={(e) =>
                                setPageLevel(Number(e.target.value))
                              }
                            >
                              {writingLevels.map((l, i) => (
                                <option
                                  key={l.id}
                                  value={i + 1}
                                  disabled={
                                    i >
                                    (outline[
                                      outline.findIndex(
                                        (p) => p.page.id === section.id,
                                      ) - 1
                                    ]?.depth || 0)
                                  }
                                >
                                  {l.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            PDF heading
                            <select
                              aria-label="Page heading"
                              value={section.kind}
                              onChange={(e) =>
                                editSection({
                                  kind: e.target.value as Section["kind"],
                                })
                              }
                            >
                              <option value="chapter">Chapter</option>
                              <option value="section">Section</option>
                              <option value="subsection">Subsection</option>
                              <option value="text">Text only</option>
                            </select>
                          </label>
                        </div>
                      </div>
                      {section.format === "structured" ? (
                        <WritingEditor
                          key={`${book.id}:${entry.id}:${section.id}`}
                          ref={writer}
                          generalComponents={
                            template.general_components ??
                            defaultGeneralComponents()
                          }
                          components={template.components || []}
                          onManageComponents={openComponents}
                          value={section.document!}
                          onChange={(document) => editSection({ document })}
                        />
                      ) : (
                        <>
                          <p className="notice">
                            Migrated ConTeXt content inside a standard page.
                          </p>
                          <SourceEditor
                            key={`${book.id}:${entry.id}:${section.id}`}
                            ref={raw}
                            label="Section ConTeXt content"
                            value={section.source || ""}
                            onChange={(source) => editSection({ source })}
                          />
                        </>
                      )}
                      <div className="editor-footer">
                        One page, one file in this language's section folder.
                      </div>
                    </div>
                    {mode === "writing" && tab === "pages" && preview()}
                  </div>
                  {tab === "references" && (
                    <div className="panel focused-panel">
                      <ReferencesPanel
                        references={book.references || []}
                        onChange={(references) => editBook({ references })}
                        onInsert={insertCitation}
                        canInsert={section.format === "structured"}
                      />
                    </div>
                  )}
                  {tab === "media" && (
                    <div className="panel focused-panel">
                      <MediaPanel
                        assets={folderAssets.filter((a) =>
                          a.media_type.startsWith("image/"),
                        )}
                        onUpload={upload}
                        onInsert={insertFigure}
                        onError={setToast}
                      />
                    </div>
                  )}
                  {mode === "assets" && tab === "fonts" && (
                    <div className="panel stage-form">
                      <FontsPanel
                        fonts={folderAssets.filter((a) =>
                          a.media_type.startsWith("font/"),
                        )}
                        attached={template.assets || []}
                        onUpload={upload}
                        onAttach={(assets) => editTemplate({ assets })}
                        onCreate={newPersian}
                        onError={setToast}
                      />
                    </div>
                  )}
                  {tab === "details" && (
                    <div className="focused-grid">
                      <div>
                        <div className="panel stage-form">
                          <label>
                            Book title
                            <input
                              aria-label="Book title"
                              value={book.title}
                              dir="auto"
                              onChange={(e) =>
                                editBook({ title: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            Template
                            <select
                              aria-label="Book template"
                              value={template.id}
                              onChange={(e) => bindTemplate(e.target.value)}
                            >
                              {ws.value?.templates.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <AuthorPanel
                          value={book.author}
                          onChange={(author) => editBook({ author })}
                        />
                        <CoverPanel
                          cover={entry.cover}
                          fieldDefaults={template.cover_defaults.fields}
                          author={book.author}
                          bookTitle={book.title}
                          assets={assets}
                          onChange={(cover) => editEntry({ cover })}
                        />
                      </div>
                      {mode === "writing" && preview()}
                    </div>
                  )}
                </section>
                {mode === "template" && (
                  <>
                    <div
                      className="template-steps"
                      aria-label="Template workflow"
                    >
                      <div className="sidebar-label workflow-label">
                        TEMPLATE BUILDER
                      </div>
                      <nav aria-label="Template stages">
                        {template.workflow.map((s, i) => (
                          <div className="workflow-row" key={s}>
                            <button
                              className={`nav-item${stage === s ? " active" : ""}`}
                              onClick={() => setStage(s)}
                            >
                              <span>{i + 1}</span>
                              {stages[s].title}
                              <small>{stages[s].description}</small>
                            </button>
                            <StageTags
                              template={template}
                              stage={s}
                              onChange={editTemplate}
                              onSelect={(v) => {
                                setStage(s);
                                setStageSelections((old) => ({
                                  ...old,
                                  [s]: v,
                                }));
                              }}
                            />
                            <div className="step-tools">
                              <button
                                aria-label={`Move ${stages[s].title} up`}
                                disabled={i === 0}
                                onClick={() => moveStage(i, -1)}
                              >
                                ↑
                              </button>
                              <button
                                aria-label={`Move ${stages[s].title} down`}
                                disabled={i === template.workflow.length - 1}
                                onClick={() => moveStage(i, 1)}
                              >
                                ↓
                              </button>
                              <button
                                aria-label={`Hide ${stages[s].title} step`}
                                onClick={() => hideStage(s)}
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))}
                      </nav>
                      <label className="add-step-label">
                        Add a template stage
                        <select
                          aria-label="Add template stage"
                          value=""
                          onChange={(e) => {
                            const s = e.target.value as Step;
                            if (s) {
                              editTemplate({
                                workflow: [...template.workflow, s],
                              });
                              setStage(s);
                            }
                          }}
                        >
                          <option value="">Choose a stage…</option>
                          {(Object.keys(stages) as Step[])
                            .filter((s) => !template.workflow.includes(s))
                            .map((s) => (
                              <option key={s} value={s}>
                                {stages[s].title}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                    <div className="template-identity panel">
                      <button className="button secondary" onClick={createBlankTemplate}>Create blank template</button>
                      <label>
                        Template name
                        <input
                          aria-label="Template name"
                          value={template.name}
                          onChange={(e) =>
                            editTemplate({ name: e.target.value })
                          }
                        />
                      </label>
                      <button
                        className="button secondary"
                        onClick={duplicateTemplate}
                      >
                        Duplicate as new template
                      </button>
                      <button
                        className="button secondary"
                        onClick={openComponents}
                      >
                        Manage components
                      </button>
                    </div>
                    <FileVersions
                      key={template.id + stage}
                      onActivate={(category, tag) => editBook({ tags: { ...book.tags, [category]: tag } })}
                      template={template}
                      stage={stage}
                      selection={fileSelection}
                      book={book}
                      onSelect={(v) =>
                        setStageSelections((old) => ({ ...old, [stage]: v }))
                      }
                      onChange={editTemplate}
                    />
                    <div hidden={!showNative}>
                      {stage === "components" && (
                        <ComponentLibrary
                          template={template}
                          onChange={editTemplate}
                        />
                      )}
                      {template.workflow.includes(stage) &&
                        stage === "languages" && (
                          <LanguagesPanel
                            directionSetups={template.direction_setups}
                            onDirectionSetups={(direction_setups) => editTemplate({ direction_setups })}
                            languages={template.languages}
                            onChange={(languages) =>
                              editTemplate({ languages })
                            }
                          />
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "layout" && (
                          <OutputsPanel
                            template={template}
                            selected={book.output_id}
                            onSelect={(output_id) => editBook({ output_id })}
                            onChange={(outputs) => editTemplate({ outputs })}
                          />
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "fonts" && (
                          <div className="panel stage-form">
                            <FontsPanel
                              fonts={assets.filter((a) =>
                                a.media_type.startsWith("font/"),
                              )}
                              attached={template.assets || []}
                              onUpload={upload}
                              onAttach={(assets) => editTemplate({ assets })}
                              onCreate={newPersian}
                              onError={setToast}
                            />
                            <h3>Shared typography</h3>
                            <p className="helper">
                              Language-specific typography is configured in the
                              Languages stage.
                            </p>
                            <SourceEditor
                              label="Shared typography"
                              value={template.setups.typography}
                              onChange={(v) => setSetup("typography", v)}
                            />
                          </div>
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "author" && (
                          <AuthorPanel
                            value={template.author_defaults}
                            onChange={(author_defaults) =>
                              editTemplate({ author_defaults })
                            }
                          />
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "cover" && (
                          <div className="focused-grid">
                            <div>
                              <CoverPanel
                                cover={template.cover_defaults}
                                design
                                author={template.author_defaults}
                                bookTitle="Book title"
                                assets={assets}
                                onChange={(cover_defaults) =>
                                  editTemplate({ cover_defaults })
                                }
                              />
                              <div className="panel stage-form">
                                <h3>Cover design command</h3>
                                <p className="helper">
                                  Design any layout with ConTeXt layers, images
                                  and MetaPost. LabCover receives title,
                                  subtitle, author, date and image; custom
                                  fields are available through labcover
                                  variables. Use proportions of paperwidth,
                                  paperheight and textwidth so the same design
                                  adapts to each output size. A blank source
                                  uses the starter layout.
                                </p>
                                <SourceEditor
                                  label="Cover design source"
                                  value={template.setups.cover}
                                  onChange={(v) => setSetup("cover", v)}
                                />
                              </div>
                            </div>
                            {preview(true)}
                          </div>
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "media" && (
                          <TemplateResources
                            assets={assets}
                            template={template}
                            onAttach={(images) => editTemplate({ images })}
                            onUpload={upload}
                            onError={setToast}
                          />
                        )}
                      {template.workflow.includes(stage) &&
                        stage === "references" && (
                          <div className="panel stage-form">
                            <h2>Reference commands</h2>
                            <p className="helper">
                              Author source records stay in Writing. Standard
                              citations render as footnotes; additional ConTeXt
                              reference definitions belong here.
                            </p>
                            <SourceEditor
                              label="Reference setup"
                              value={template.setups.references}
                              onChange={(v) => setSetup("references", v)}
                            />
                          </div>
                        )}
                      {template.workflow.includes(stage) &&
                        (stage === "symbols" ||
                          stage === "formulas" ||
                          stage === "metapost") && (
                          <ComponentsPanel
                            kind={
                              stage === "symbols"
                                ? "symbol"
                                : stage === "formulas"
                                  ? "formula"
                                  : "metapost"
                            }
                            components={template.components || []}
                            onChange={(components) =>
                              editTemplate({ components })
                            }
                          />
                        )}
                      {!template.workflow.length && (
                        <div className="notice">
                          Add a template stage from the menu to start designing.
                        </div>
                      )}
                      <details className="advanced-setups">
                        <summary>Shared setup files</summary>
                        <div className="panel stage-form">
                          <div className="tabs">
                            {(
                              [
                                "layout",
                                "typography",
                                "components",
                                "cover",
                                "references",
                              ] as const
                            ).map((k) => (
                              <button
                                key={k}
                                className={`tab${setupTab === k ? " active" : ""}`}
                                onClick={() => setSetupTab(k)}
                              >
                                {k}
                              </button>
                            ))}
                          </div>
                          <SourceEditor
                            key={setupTab}
                            label={`${setupTab} setup source`}
                            value={template.setups[setupTab]}
                            onChange={(v) => setSetup(setupTab, v)}
                          />
                        </div>
                      </details>
                    </div>
                  </>
                )}
                {mode === "build" && <BuildLab book={book} template={template} target={buildTarget}
                  onTarget={setBuildTarget} onEntry={chooseEntry} onOutput={(output_id) => editBook({ output_id })}
                  onBuild={() => void buildPDF()} building={building || ws.saving} result={result}
                  preview={preview(buildTarget === "template-cover")} />}
                {mode === "project" && (
                  <ProjectFiles
                    files={files}
                    loading={filesBusy}
                    onRefresh={() => void refreshFiles()}
                  />
                )}
                {mode === "skills" && (
                  <>
                    <div className="notice">
                      AI connections are not available yet. These instructions
                      are editable but are not sent to a model.
                    </div>
                    {ws.value?.skills.map((s) => (
                      <div className="panel stage-form skill-card" key={s.id}>
                        <label>
                          Skill name
                          <input
                            aria-label="Skill name"
                            value={s.name}
                            onChange={(e) =>
                              editSkill(s.id, { name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Scope
                          <input
                            value={s.scope}
                            onChange={(e) =>
                              editSkill(s.id, { scope: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Instructions
                          <textarea
                            className="code-area"
                            aria-label="Skill instructions"
                            value={s.instructions}
                            dir="auto"
                            onChange={(e) =>
                              editSkill(s.id, { instructions: e.target.value })
                            }
                          />
                        </label>
                      </div>
                    ))}
                    <button
                      className="button secondary"
                      onClick={() =>
                        ws.change((w) => ({
                          ...w,
                          skills: [
                            ...w.skills,
                            {
                              id: uid(),
                              name: "Untitled skill",
                              scope: "General",
                              instructions: "",
                            },
                          ],
                        }))
                      }
                    >
                      + New skill
                    </button>
                  </>
                )}
              </>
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

