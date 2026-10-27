# ConTeXt Lab

A browser-based writing and template workspace built with **Go + TypeScript**. The interface is React, with ProseMirror for structured writing and CodeMirror for source editing. The compiled interface is embedded into the Go executable; Node.js is a build-time dependency, not a runtime requirement.

## Current capabilities

- Multiple books, independent reusable templates, and editable skill instructions.
- Working **Books & sources** and **Files & media** tabs: per-book source records, footnote citations, PNG/JPEG upload and figure insertion with captions/width.
- Template Studio font uploads (TTF/OTF), explicit font attachments, and a separate Persian + emoji starter adapted from ConTeXt-AdvancedKit.
- Portable ZIP export with separate `main.tex`, `setup.tex`, `content.tex` and required resource files. Structured books include referenced images and attached fonts; source books include the shared asset library because arbitrary TeX may select files dynamically.
- Restoration of the last successful PDF after reopening a book, and explicit engine file/line diagnostics when present.
- A writing mode for chapters, sections, paragraphs, bold/italic text, quotations, and undo/redo. The document tree is stored separately from template setup and exported to ConTeXt with text escaping.
- A separate source-book mode for unrestricted ConTeXt, Lua and MetaPost content. Raw source is preserved; the app does not attempt lossless conversion of arbitrary TeX into visual content.
- Read-only generated ConTeXt, PDF preview, and bounded build diagnostics.
- Explicit saves (Ctrl/Cmd+S), atomic file replacement, and revision checks that reject conflicting edits from another tab.
- Container-based compilation through rootless Podman, with a deadline, cancellation, no network, read-only container root, and CPU/memory/PID limits. A failed build retains the previous successful PDF.

This is a local, single-user development preview. AI providers, an in-app MCP connection/server, image generation, formal bibliography styles, arbitrary project-file management, custom template components, template versions/migrations, and authenticated LAN/VPS access are **not implemented yet**. The application reports these limits explicitly. The old Rust prototype is superseded; its unversioned data format is not a compatibility contract.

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
| `CONTEXT_LAB_DATA` | `./data` | Private workspace and last successful PDFs |
| `CONTEXT_LAB_IMAGE` | unset | Trusted local Podman image with `context` on `PATH` |
| `CONTEXT_LAB_DEV_ORIGIN` | unset | Set to `http://127.0.0.1:5173` only for Vite development |

Run one application instance per data directory. Back up this directory before upgrades. Corrupt or unsupported workspace data is rejected rather than silently replaced. Conflict messages require copying your unsaved edits before reloading; automatic conflict merging is not implemented.

### Compile a PDF

Install rootless Podman and provision a trusted local ConTeXt image. It must support the caller's user ID, a writable `/work` and `/tmp`, and a read-only root filesystem. The program never automatically pulls images or executes ConTeXt directly on the host.

```sh
CONTEXT_LAB_IMAGE=your-local-context-image ./bin/context-lab
```

Choose a book and template, then select **Build PDF**. Template setup is placed before `\starttext`; book content is inside the document wrapper. The generated-source view shows the exact source from the last saved snapshot.

**Container confinement is not a complete hostile-document security boundary.** Disk usage is not quota-limited, and TeX/Lua can execute code inside the compiler container. Use trusted local documents and images. The server binds exclusively to loopback, validates Host/Origin, and has no login or TLS; do not expose it through port forwarding or a proxy. LAN/VPS support needs authentication, authorization, quotas and a hardened worker design first.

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

Browser tests start an isolated Go server and use a temporary data directory. Go runner tests use an explicit fake Podman executable; they do **not** prove that real ConTeXt/PDF rendering works. The generated document, split-file export, MetaPost smoke input and AdvancedKit-derived Persian/emoji setup have been compiled through the user-provided LMTX MCP and representative PDFs visually checked. This validates the exported inputs; local Podman/image provisioning remains unverified in this environment.

## Persian, emoji and resource workflow

In **Template Studio**, upload a Persian font such as AdvancedKit's `m-Vazirmatn_wght.ttf` and optionally its `m-Twemoji.Mozilla.ttf`. Open **Persian + emoji starter (AdvancedKit)**, select the font files, and create a separate Persian template. Choose that template for a book. Fonts are copied into the isolated build and ZIP export; they do not need to be installed on the host.

For a custom template, attach the required fonts and reference their displayed exact generated filenames with `file:` in setup. The starter follows AdvancedKit's Persian font features, variable weights, bidi and color-emoji fallback. A compatible variable Persian font is needed for its weight mappings; it does not guarantee all fonts or all emoji sequences work. Fonts retain their own licenses and are not bundled with the application.

Images are limited to 5 MiB and 20 megapixels; font uploads to 5 MiB. The shared library is limited to 100 assets / 50 MiB. Font upload validates SFNT structure and table bounds; glyph interpretation is left to the isolated engine. There is no asset deletion, font editing or automatic licensing/attribution collection yet. Preserve the appropriate license notices when sharing an export.

Repository-local AI guidance is in [the Persian skill](skills/context-persian/SKILL.md), linked to [AdvancedKit's canonical skill](https://github.com/seyalco/ConTeXt-AdvancedKit/blob/main/skills/context-persian/SKILL.md). These are instructions for agents reading the source, not automatically installed personal ChatGPT skills.

See [architecture](docs/architecture.md) and [development roadmap](docs/roadmap.md).
