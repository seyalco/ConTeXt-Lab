# Foundation Decisions

This folder records **why** the product is the way it is, not **what** it currently is.

- **What** (current code state, commands, APIs) lives in `README.md` and `docs/*`.
- **Why** (the reasons behind the foundational decisions, rejected alternatives, consequences) lives here.

The split is deliberate: "what" documentation goes stale with every release, while "why" stays correct until a decision actually changes.

## Who should read this

- **The human owner:** before any new architectural decision, and as a reminder of why the product takes this shape.
- **Any agent/model working on this repository:** before touching architecture, folder structure, data model, compilation path, or interfaces. If a change conflicts with one of these decisions, **say so explicitly** and ask for the decision to be changed; never bypass it silently.

## Maintenance rules

1. Each decision is one numbered file with a status (Accepted / Superseded / Draft), a date, and the sections **Decision / Why / Rejected alternatives / Consequences**.
2. When a decision changes, the old file is not deleted; it is marked `Superseded` and points to the new one.
3. Do not mix "implemented" and "tested" with "decided"; this folder only holds the decision level.
4. If a code change invalidates one of these decisions, **the same PR** updates the corresponding file.

## Index

| File | Topic | Key decision |
|---|---|---|
| [001-web-app-not-desktop.md](001-web-app-not-desktop.md) | Product shape | It is a web app, not a desktop app; local by default, server on request |
| [002-one-core-three-adapters.md](002-one-core-three-adapters.md) | Software architecture | One core in `internal/app`, three adapters: HTTP / CLI / MCP |
| [003-compilation-and-sandbox.md](003-compilation-and-sandbox.md) | Build & security | Never raw TeX on the host; three runners; the container is its own sandbox |
| [004-data-model-tags-projects.md](004-data-model-tags-projects.md) | Data model | Independent projects, versioned `workspace.json`, the tag contract |
| [005-distribution-and-installer.md](005-distribution-and-installer.md) | Distribution & install | Single binary + OCI image + `setup` TUI; no separate GUI installer |
| [006-auth-and-remote-access.md](006-auth-and-remote-access.md) | Access security | Multi-user accounts and roles; loopback by default; a network bind without auth is impossible |
| [007-ui-ux-principles.md](007-ui-ux-principles.md) | User interface | Three navigation levels, one primary action, single token set, RTL from day one |
| [008-ai-interface.md](008-ai-interface.md) | AI interface | CLI with `--json`, standard MCP, dry-run + diff + audit, no raw shell |
| [009-licensing.md](009-licensing.md) | Licensing | Permissive (Apache-2.0) for our code; ConTeXt/LMTX stays GPLv3, external and unlinked |

## Relation to the other documents

- `PROJECT_CONTEXT.txt` — conversation history, priorities and design language (it carries part of the "why" too).
- `docs/architecture.md` and `docs/project-format.md` — implementation shape and file format.
- `AGENTS.md` — working rules and checks.
- This folder — the durable decisions.
