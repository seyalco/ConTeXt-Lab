# Product direction and implementation boundaries

The writing desk is the primary product, with independent book content and reusable templates. Template studio is for layout, fonts, setup and reusable commands; a future template manifest can expose friendly components to the writing desk. A book should record its template version, while template migrations should be explicit, reviewable and reversible. No migration is currently implemented.

The current preview stores one shared workspace in a JSON file and provides raw ConTeXt content and setup fields. The two editing experiences are separated, but the friendly component editor, references, media library, multi-file templates, and font management are not yet implemented. Skill instructions are data, not an AI integration. The application currently has no model provider, image generation, or MCP server.

## Priorities

1. Validate the Linux writing/build loop with a real ConTeXt image and fixtures, then support multiple source files, media, font resources, and useful diagnostics.
2. Introduce a versioned template package and component manifest; expose its components in a writing editor without mixing author content with template source. Design non-destructive update previews and migration rollback.
3. Introduce authenticated users, authorization, durable multi-user persistence, quotas and isolated build workers before any LAN/VPS deployment. A per-job container is not by itself a complete multi-tenant security boundary. Add resource and disk limits, job cancellation, worker cleanup, audit logging, and hostile-input tests.
4. Add provider configuration and explicit skill selection, reviewable AI suggestions and image generation, with secrets stored server-side. Implement a standards-compliant MCP endpoint with authentication, origin validation, scoped access, safe tool boundaries and tests. Only expose actual implemented capabilities; do not report fake connection status.
5. Add translations through message catalogs and test UI layout and bidirectional writing in real RTL locales. Separate the document direction from interface direction.

Later possibilities include richer ConTeXt diagnostics, documentation search, source/PDF navigation, continuous compilation, and MetaPost previews. Emacs-specific suggestions in the older archive do not define this product's UI.

## Data and builds

`workspace.json` is stored under `CONTEXT_LAB_DATA` (default `./data`). Saves are optimistic: the client sends the revision it read and receives a conflict instead of overwriting a newer save. The format is an early internal schema: back up the directory before upgrading.

A build snapshots a saved book and template, creates a temporary directory and runs a locally provisioned ConTeXt container with rootless Podman. It disables the network and drops capabilities, sets time, CPU, memory and PID limits, and retains a PDF only on success. The container image is trusted configuration, not user supplied. ConTeXt and arbitrary TeX/Lua content are potentially executable. Container confinement is not a promise of safety against a hostile document; use only trusted local content and a trusted image. Disk usage is not yet quota-limited.

By design the server currently binds to loopback and accepts only matching local Host/Origin headers. It has no authentication or TLS. LAN/VPS support requires a deliberate security design; do not expose this preview to the internet, forward it through a proxy, or treat it as a multi-user service.
