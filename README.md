# ConTeXt Lab

A browser-based writing and template workspace built with **Go + TypeScript**. The interface is React, with ProseMirror for structured writing and CodeMirror for source editing. The compiled interface is embedded into the Go executable; Node.js is a build-time dependency, not a runtime requirement.

## Welcome: a first template (v0.7)

Choose **New project**, give it a name, and open your independent copy of **Welcome**. A fresh installation includes Welcome in Main automatically. Existing installations get a separate Welcome project: choose **Open Welcome example**. The example is seeded once, so your edits survive restarts. The example contains an editable cover, two chapters, A5/A4 output profiles, a Warm typography variant, an editable Idea card, a formula, a MetaPost drawing and a generative cover. It uses ConTeXt's bundled Latin Modern fonts, with no font upload needed for the English sample.

1. Open **Start here** above the workspace for the guided path and compiler check. **View compiled Welcome sample** opens the bundled original PDF, even before a compiler is configured. Build PDF generates output for your own edits.
2. In **Writing**, replace the sample text. Use **Book & cover details** for cover content.
3. In **Template**, rename your design and change Fonts, Page sizes or Cover design. **Duplicate as new template** keeps another design in the same project. **Create blank template** creates an independent empty design with a new blank book.
4. Try **Compile tags → Theme → Warm**, then **Shared / no tag**, to compare the heading design. In any stage, expand **Files & tag folders → Create a tag for this file**. Choose an existing category or create one, enter a tag name and create the version. Its source is copied from the edited version or shared source. The checkbox selects the new tag for the next build; unchecking it lets you prepare a version without activating it.
5. Edit the new version, select an output size and click **Build PDF**. Building saves changes first. From Cover design or Book & cover details, the build action previews only the cover; return to pages to build the complete book.

Language tags are created in **Languages → Add language**; size tags in **Page sizes → Add output profile**. Other tags can be reused across stages through **+ Tag version**. For assets, create a folder and choose its tag conditions. A category groups alternatives (Edition); a tag is one choice (Teacher); a file version is the code used for that choice. Multiple categories combine with AND.

**Compiler check** inspects Podman and the configured local image without pulling or executing it. It does not claim that ConTeXt works until a build succeeds. If setup is missing, follow **Compile a PDF** below. Editing and ZIP export remain available. The ChatGPT MCP compiler is not automatically connected to the standalone app.

## Writing, Template and Assets

**Writing** uses an ordered page outline. Create and title pages, move them into reading order, and write in Text-maker. Every page becomes its own file in the active language's `Sections` folder. Book/cover details are a separate writing tab; images, fonts and source records live in Assets. The Writing language selector can open or create independent entries directly. Writing does not expose font or page-size code.

**Writing navigation:** below the language chooser, Chapter → Section → Subsection selectors show only children of the selected parent. Add pages at any level and jump straight to their text. Customize levels renames the book’s levels or adds/removes levels (1–8); languages share level names but keep independent page outlines. Removing a level preserves all pages and text at the nearest remaining level. Sidebar moves carry an entire branch with its children. Navigation level and PDF heading are independent.

**Template** has a horizontal, configurable stage rail above the design editor. The persistent left navigation separates Writing (Sections), Template (Setups), and Assets (Sources); project structure and Instructions are secondary tools. Language tabs appear in Writing and output-size tabs in Template. Add, hide and reorder languages, page sizes, typography, author defaults, cover design, symbols, formulas, MetaPost drawings, reference commands and template resources. These stages build the template; they are not steps imposed on authors. Hiding a stage preserves its definitions. Formula, symbol and MetaPost components immediately become available in the text-maker's **Custom** toolbar group. Pages store stable component IDs, so changing the definition updates their generated output.

Define several languages in a template, then add independent writing entries to a book. Each entry has its own page tree, cover content and `section/<language>` directory. Template setup and resources remain shared. Define several named output profiles (A4, A5, Letter or custom millimetres) for the same content. Select an entry/profile to build; exports contain every variant.

**Template-driven components:** open Manage components in Template (or Edit components beside the writing tools). General components configure supported paragraph, heading and inline semantics: names, order, visibility and emitted ConTeXt with `#1` as the author's content. Custom components include reusable symbols, formulas, MetaPost drawings, free ConTeXt commands and editable text blocks. Both groups appear directly in Writing. Hiding a component keeps existing content and its output definition; Undo/Redo are separate editing tools. Text blocks preserve selected inline formatting, allow editing inside the document, and export escaped author content through a stable component ID. Legacy templates inherit the standard general controls until explicitly configured; an explicit empty general list means no general buttons.

**Compile tags:** the left sidebar lists the active language, output and user-defined categories such as edition or audience. Manage tags creates categories and stable tag IDs; renaming a displayed tag preserves its conditions. Each template stage exposes file/version tabs. Add custom setup files, retain an unconditional Shared version, and define tagged versions of built-in or custom files. Conditions across categories are AND; the most specific matching version replaces Shared for that file. No match uses Shared, while tied matches stop compilation with an explicit conflict. Unrelated shared files always load. Native language and output profiles provide automatic tags; choose "From custom setup" for an output whose page size should be controlled by source rather than a fixed profile size.

**Organized resources:** Assets can create nested folders such as `fa/figures`, assign conditions, upload into the selected folder, and move existing image/font files without breaking their stable references. Subfolders inherit parent conditions. Exports keep real folder paths under `sources/folders`; selected wrappers search shared and matching folders. Folder conditions control lookup, not permissions: an explicit resource reference remains explicit. The full ZIP carries resources for all exported variants.

Exports follow AdvancedKit’s component-local structure: shared files in `setups/`, explicit `section/en/` and `section/fa/` manuscripts, portable `sources/`, and tag folders such as `setups/fa-print/` for differences. See [the project format](docs/project-format.md). This follows StarterKit/AdvancedKit's separation of concerns without claiming to open every existing ConTeXt project unchanged. Legacy v0.3 workspaces migrate on load; their exact original JSON is backed up before the first save. Arbitrary external projects need an explicit reviewed migration, guided by [the repository migration skill](skills/SKILL.md).

**Custom covers:** add named fields in the Cover design stage (for example `institution` or `link`). Authors fill the generated fields independently for each language under Book & cover details. Template defaults are inherited until overridden, including an explicitly blank value. Read custom values using `\getvariable{labcover}{institution}` in the unrestricted cover source. The five-argument `LabCover` command remains compatible. Use `\paperwidth`, `\paperheight`, `\textwidth`, `em` and `ex` for proportional layouts; inspect each output size for overflow. Assets currently supports PNG/JPEG images, TTF/OTF fonts and reference records; it is not yet an arbitrary-file manager.

Other implemented features include uploaded PNG/JPEG figures, TTF/OTF font attachments, an AdvancedKit-derived Persian/emoji preset, per-book footnote references, separate cover previews, generated-file inspection, ZIP exports, atomic revision-checked saves, and isolated Linux builds using an existing LMTX installation or a configured Podman image. Previous successful PDFs are retained separately for each book/entry/output/active-tag selection/preview target.

This is a local, single-user preview. AI providers, an in-app MCP client/server, image generation, full publication bibliography styles, automatic external-project imports, template version upgrades, and authenticated LAN/VPS hosting remain unimplemented. Skills are editable instructions; they do not imply a connected AI runtime.

Light appearance uses neutral paper/slate surfaces; dark appearance uses charcoal surfaces, brighter text and a limited blue accent. The moon/sun button in the header switches between light and dark appearance. The first visit follows the system theme; an explicit choice is kept in this browser and synchronized across tabs. If browser storage is unavailable, toggling still works for the current session. Code editors update their palette without resetting unsaved content or undo history.

## Manage tags and local folders

Use **Manage tags** to add Edition or Theme starters, create your own categories, and rename tags without breaking existing bindings. New tags receive readable stable IDs. Used tags cannot be removed until their file, resource-folder or book bindings are detached; unused tags and categories can be removed directly.

In each Template stage, **Files & tag folders** shows the editing path and the version selected by the current compile tags. The parent is Shared; only differences belong in tag folders. Reopening an existing one-tag condition does not create a duplicate. **Add version for current tags** creates the combined condition in one step. A live conflict explanation appears when equally specific versions match.

**Project structure** groups Writing, Template, Resources and build targets, with a file-name/path filter. `sources/tags.json` records folder aliases and stable bindings. This is the same AND / most-specific / conflict contract as [AdvancedKit](https://github.com/seyalco/ConTeXt-AdvancedKit), implemented through Lab's shared Go operations.

## Build and run

Requirements: **Go 1.23+**, **Node.js 22.12+** and npm.

On Fedora, install the standard Go toolchain if `go` is not found:

```sh
sudo dnf install golang
go version
```

Use the `golang` package, rather than selecting the alternative `gcc-go` compiler suggested by the shell. See the [Fedora Go installation guide](https://developer.fedoraproject.org/tech/languages/go/go-installation.html).

In the repository directory:

```sh
npm --prefix web ci
npm --prefix web run build
go run ./cmd/context-lab
```

Open **http://127.0.0.1:3321**. To produce a standalone executable:

```sh
mkdir -p bin
go build -trimpath -o bin/context-lab ./cmd/context-lab
./bin/context-lab
```

The executable includes the web assets. It requires neither Rust nor Node.js at runtime. ConTeXt compilation still requires Podman and a trusted compiler image.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `CONTEXT_LAB_PORT` | `3321` | Nonzero local port |
| `CONTEXT_LAB_PROJECTS` | `~/Documents/ConTeXt-Lab` | Root folder containing independent projects; also configurable with `--projects-dir` |
| `CONTEXT_LAB_DATA` | `./data` (legacy migration input) | Previous single-workspace directory. When explicitly set and no projects override is supplied, projects default to `<data>/projects` |
| `CONTEXT_LAB_IMAGE` | unset | Optional trusted local Podman image with `context` on `PATH`; overrides the local LMTX runner |
| `CONTEXT_LAB_CONTEXT_ROOT` | unset | Dedicated standalone LMTX installation folder, used if no folder is saved in Build lab |
| `CONTEXT_LAB_DEV_ORIGIN` | unset | Set to `http://127.0.0.1:5173` only for Vite development |

The sidebar's **Project** selector creates and opens independent projects. **Saved on this computer** shows the absolute current project folder and projects root. Each project has its own `workspace.json`, `assets/`, and `outputs/` containing successful PDFs. Books and templates can be shared inside a project; resources and revisions do not cross project boundaries. Switching projects saves current edits first. Selection is kept in the page URL, including resource and PDF requests, so separate tabs can edit separate projects safely.

Choose a folder when starting the app:

```sh
./bin/context-lab --projects-dir "$HOME/Documents/My-ConTeXt-Projects"
# Or set CONTEXT_LAB_PROJECTS to an absolute or relative folder path.
```

The setting is supplied at startup; the UI displays it. The first launch copies a previous `CONTEXT_LAB_DATA/workspace.json` and its resources/PDFs into `main/`, retaining the old directory unchanged. Migration publishes the new project only after validating the complete copied workspace. Existing projects are reopened without repeating migration. The default project is **Main**. Legacy generated “Original text/typography/layout” labels become “Main text/typography/layout”; existing v2 IDs are retained to preserve references and PDF paths.

**Project structure** is a recursive folder viewer with collapse/expand controls, path search, file previews and arrow-key navigation. It displays the saved book's generated AdvancedKit build/export tree (`setups/`, `section/`, `sources/`, `targets/`); these sources are derived from the project model and are written into the downloaded ZIP, rather than presented as manually editable files on disk.

Run one application instance per projects root. Back up this root before upgrades. Corrupt or unsupported workspace data is rejected rather than silently replaced. Conflict messages require copying your unsaved edits before reloading; automatic conflict merging is not implemented.

### Compile a PDF in Build lab

Open **Build → Outputs** in the sidebar. Choose a language entry, output size and full book or cover, then select **Build PDF**. The app saves your edits first, displays the result and log, and keeps the last successful PDF for each selection in the project's `outputs/` folder. Existing PDFs saved by older releases remain readable.

On Linux, the default compiler uses your **existing standalone ConTeXt LMTX** inside Bubblewrap. It looks for a saved installation folder, `CONTEXT_LAB_CONTEXT_ROOT`, `CONTEXT_ROOT`, a compatible `context` on PATH, or `~/context`. Install Bubblewrap and util-linux (Fedora: `sudo dnf install bubblewrap util-linux`). In Build lab, enter the dedicated LMTX root containing `tex/texmf-*/bin/context`, save it, and select **Test compiler** for a real isolated PDF smoke test. If you already use the ConTeXt LMTX MCP, its `CONTEXT_ROOT` is the same installation folder. The folder setting is stored in `.context-lab-compiler.json` under the projects root and shared between projects; it contains no credentials. User and network namespaces must work. A missing sandbox produces an error, never an unsandboxed fallback.

To install LMTX, use the [official installation guide](https://lmtx.pragma-ade.nl/install-lmtx/installation.pdf). Installation and compiler updates are not performed automatically. If `CONTEXT_LAB_IMAGE` is set, the app instead uses that trusted local Podman image as in earlier versions; it is never pulled automatically.

The sandbox mounts the LMTX installation and system libraries read-only, disables networking, and limits memory, CPU, file sizes, temporary files and output size. ConTeXt and its dependencies are still executable code; use trusted installations and documents. The server binds exclusively to loopback, validates Host/Origin, and has no login or TLS; do not expose it through port forwarding or a proxy.

### Develop the interface

In one terminal:

```sh
CONTEXT_LAB_DEV_ORIGIN=http://127.0.0.1:5173 go run ./cmd/context-lab
```

In another:

```sh
npm --prefix web run dev
```

Open http://127.0.0.1:5173. Rebuild the interface before producing the standalone Go executable.

## Checks

```sh
npm --prefix web ci
npm --prefix web run build
go test -race ./...
go vet ./...
npm --prefix web exec -- playwright install chromium
npm --prefix web run test:e2e
```

Browser tests start an isolated Go server and use a temporary data directory. Go runner tests use explicit fake sandbox and Podman executables; they do **not** prove that real ConTeXt/PDF rendering works. For an opt-in test of the installed LMTX and Bubblewrap path, run `CONTEXT_LAB_TEST_ROOT=/absolute/path/to/context go test ./internal/build -run TestRealBubblewrapWhenConfigured -v`. The standard nested-file project with a cover, formula and MetaPost component was compiled through the user-provided LMTX MCP. The new language-specific Persian entry with Vazirmatn and a representative color-emoji subset was also compiled and visually checked; A5 full-book and A4 cover-only PDFs were verified. This validates the exported inputs; local Podman/image provisioning remains unverified in this environment.

## Persian, emoji and resource workflow

In **Template Studio**, upload a Persian font such as AdvancedKit's `m-Vazirmatn_wght.ttf` and optionally its `m-Twemoji.Mozilla.ttf`. Open **Persian + emoji starter (AdvancedKit)**, select the font files, and create a separate Persian template. The new template preserves existing language entries. In Writing, add its Persian entry to the book. Fonts are copied into the isolated build and ZIP export; they do not need to be installed on the host.

For a custom template, attach the required fonts and reference their displayed exact generated filenames with `file:` in setup. The starter follows AdvancedKit's Persian font features, variable weights, bidi and color-emoji fallback. A compatible variable Persian font is needed for its weight mappings; it does not guarantee all fonts or all emoji sequences work. Fonts retain their own licenses and are not bundled with the application.

Images are limited to 5 MiB and 20 megapixels; font uploads to 5 MiB. The shared library is limited to 100 assets / 50 MiB. Font upload validates SFNT structure and table bounds; glyph interpretation is left to the isolated engine. There is no asset deletion, font editing or automatic licensing/attribution collection yet. Preserve the appropriate license notices when sharing an export.

Repository-local AI guidance is in [the Persian skill](skills/context-persian/SKILL.md), linked to [AdvancedKit's canonical skill](https://github.com/seyalco/ConTeXt-AdvancedKit/blob/main/skills/context-persian/SKILL.md). These are instructions for agents reading the source, not automatically installed personal ChatGPT skills.

See [architecture](docs/architecture.md) and [development roadmap](docs/roadmap.md).


### Language tags and direction bindings

Writing → Add writing language asks only for the language name and code. New languages start unbound. In Template → Languages, bind each language to `setups/LTR.tex` or `setups/RTL.tex`. Expand Shared direction setup files to edit these two sources; every bound language uses the same file. Existing direction choices are retained when loading older projects. Typography and Persian font shaping remain separate language settings. Both files are included in PDF builds and ZIP exports. Conditional language versions may override the generated binding.
