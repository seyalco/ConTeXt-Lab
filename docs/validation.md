# v0.5 validation

On 2026-10-27 the production TypeScript/Vite build, all Go tests with the race detector, `go vet`, and seven browser workflows passed. The browser suite covers page creation/order/persistence, template-only stages and component insertion, custom size profiles, independent language pages and export, figure/citation insertion, Persian font attachments, cover target selection, and narrow/RTL interface overflow.

Project tests additionally cover language/output wrapper isolation, custom dimensions, separation of component definitions, cover-body isolation, exact schema-v1 backup bytes, raw image attachment preservation, unsafe generated paths and separate PDF retention. Runner tests use a fake Podman executable and check nested directory creation. They do not establish real Podman provisioning.

Exact Go-generated project files were reconstructed inside the offline MCP job without flattening or rewriting their internal paths, then compiled using ConTeXt 2026.07.29 11:46 / LuaMetaTeX 2.11.09. Representative outputs were rendered and visually inspected:

| Input | Verified result |
| --- | --- |
| English entry, A5, enabled cover, formula and MetaPost component | Two pages; independent cover plus chapter, E=mc² and blue circle |
| Cover-only target, A4 | One A4 page; cover fields and author, no body |
| Persian entry, A5, AdvancedKit Vazirmatn plus representative Twemoji subset | Joined Persian, ZWNJ, Latin text, Persian digits and color emoji; no missing-character diagnostics |

The Persian test used the actual `persianPreset` output, canonical font resource paths and structured text exported by Go. Test fonts were supplied only to the isolated job, not bundled in the repository. This is representative coverage, not a guarantee for every font/emoji or every AdvancedKit source tree. Temporary download URLs are not persisted here.

Local rootless Podman compilation, authenticated network hosting and in-app AI/MCP execution remain unverified or unimplemented as described in README.


## Workspace navigation redesign

The production frontend build, Go race tests and vet, and nine browser workflows passed for the workspace redesign on 2026-10-27. Tests cover the three left-navigation workspaces, horizontal template stages, independent language and output-size tabs, resource insertion returning to Writing, custom cover defaults and per-language persistence, and narrow/RTL layouts. Go tests verify escaped custom values, inherited defaults, independent entry exports, template-only preview defaults and rejection of unsafe field keys.

The exact generated nested cover project, including custom institution/link fields and a proportional layout, compiled with the remote LMTX engine and its one-page PDF was rendered and visually inspected. This does not verify local Podman provisioning or a visual drag-and-drop cover designer; cover layout is still edited as ConTeXt source. Assets supports the existing raster/font/reference types, not arbitrary external files.
