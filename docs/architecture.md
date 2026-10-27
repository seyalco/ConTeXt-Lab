# Architecture

## Decisions

**Go owns the application service and host process. TypeScript owns the browser. ConTeXt owns PDF rendering.** A single Go executable serves an embedded production interface. This keeps runtime deployment independent of Node.js while using browser-native editor libraries. No microservices or mandatory external database are introduced for this local preview.

| Module | Responsibility |
| --- | --- |
| `cmd/context-lab` | Configuration, loopback listener, shutdown |
| `internal/workspace` | Versioned document model, validation, ConTeXt export, filesystem persistence |
| `internal/app` | Shared operations: read/save workspace, export source, build a saved snapshot, retrieve PDF |
| `internal/build` | Compiler runner interface and isolated Podman process |
| `internal/server` | HTTP adapter, security headers, request validation, static assets |
| `web/src` | React interface, ProseMirror writing, CodeMirror source editing, typed API |
| `web/assets.go` | Embedded production web assets |

Future MCP and AI adapters must call `internal/app` operations instead of maintaining their own filesystem mutation or build paths. Current MCP and AI functionality is not implemented.

## Content and design are different data

A structured book's canonical content is a validated document tree. A template's canonical source is its setup code. Export joins an immutable saved book/template snapshot into a build input. Generated ConTeXt is a derived artifact, never a second editable source of truth.

Source-mode books explicitly opt into raw ConTeXt. There is no promise to round-trip arbitrary TeX, Lua or MetaPost through ProseMirror. The two book modes do not automatically convert into each other. This prevents silent corruption or loss of advanced source code.

Structured export currently supports paragraphs, headings (levels 1–6), strong/emphasis/monospace marks, quotations, hard breaks, code blocks and rules. It escapes TeX-special characters in text. It does not yet provide references, figures, tables, custom template nodes, math, or semantic TeX diagnostics. CodeMirror is a general source editor here; a ConTeXt-specific language service is not implemented.

Custom components should eventually be declared by a versioned template manifest. Each component needs a stable identifier, content/property schema, editor presentation, and an explicit ConTeXt export mapping. Template-defined code is trusted and must not be confused with escaped author text.

## Persistence and concurrency

The local workspace uses a single versioned JSON file. Validation rejects duplicate/unsafe IDs, broken template references, invalid document shapes, unknown fields and unsupported schema versions. An optimistic revision prevents a stale tab overwriting a newer save. Writes use a temporary file, sync, and rename. This is a one-instance local persistence layer, not a distributed database or multi-user transaction system.

PDFs are retained separately and published only after success. A busy build is rejected instead of queuing unbounded HTTP requests. A future durable queue can replace this behind the service interface. Multiple instances must not share the same data directory.

## Compiler boundary

The worker receives generated source rather than arbitrary host paths. It creates a job directory and invokes a locally configured image through an argument array (no shell interpolation). Jobs have a unique container name for cleanup, no automatic image pulling, no network, restricted capabilities, PID/CPU/memory limits, a bounded diagnostics buffer, a 90-second deadline, and an output size limit. Failed, cancelled and timed-out jobs clean up their temporary directory; container removal is attempted even when the request was cancelled. A successful output must be a regular file with a PDF header.

This does not solve malicious-document isolation completely: disk quotas, image provenance, kernel/container vulnerabilities, process-crash recovery, and persistent job auditing remain open work. Rootless Podman and trusted documents are requirements of the current preview.

## Browser and localization

The writing view uses ProseMirror and preserves author content independently of design. CodeMirror handles raw and generated source; neither editor is recreated for each keystroke. Document direction is separate from interface direction, with automatic bidirectional text in author fields and logical CSS properties.

An English message catalog and an independent interface direction are initial localization hooks. Not all labels and server errors have been extracted, no other locale is shipped, and full RTL interface/font/accessibility testing is still required. UTF-8 text support does not automatically configure the correct fonts/language/direction in the generated PDF; that belongs to the template.

## Remote hosting

The current server is intentionally loopback-only with Host/Origin checks and cross-site fetch rejection. Secure LAN/VPS support requires a separate milestone: authentication, authorization for every operation, TLS/proxy trust rules, workspace isolation, quotas and background workers. Binding to `0.0.0.0` alone is not an acceptable implementation of that milestone.
