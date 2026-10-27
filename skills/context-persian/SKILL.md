---
name: context-persian
description: Work on Persian text, variable fonts, emoji fallback, media, sources and portable ConTeXt exports in ConTeXt Lab. Use when adding template resources, investigating bidi or missing glyphs, or validating generated PDF output with the ConTeXt LMTX connector.
---

# Persian and portable resources in ConTeXt Lab

Read the current code before editing. Use [AdvancedKit's canonical workflow](https://github.com/seyalco/ConTeXt-AdvancedKit/blob/main/skills/context-persian/SKILL.md) and its references for Persian shaping, mixed-direction text, fonts, emoji, resource layout and portable compilation. If that checkout is available locally, read its skill directly. Do not assume instructions from an older snapshot still match changed setup files.

## Apply the right layer

- Keep author content in the structured document or an explicitly chosen raw-source book. Preserve Unicode, Persian ZWNJ and emoji sequences.
- Keep shaping, font features, bidi, paper and reusable commands in template setup. `web/src/persianPreset.ts` adapts AdvancedKit's feature/fallback/typeface patterns.
- Configure Persian shaping independently of `\mainlanguage[fa]` and `\setupdirections[bidi=global,method=one]` / `\setupalign[r2l]`. Never reverse author strings to repair direction.
- Upload TTF/OTF fonts through Template Studio and attach them to the template. The persisted `template.assets` lists exact stored filenames. A font mentioned in raw setup but not attached is not automatically available to a structured book's compiler.
- Keep image insertion in the writing workspace. Structured figures reference generated PNG/JPEG asset IDs and store caption/width separately from design.
- Keep per-book source records in `book.references`; citations reference IDs and currently export as footnotes. Do not claim full BibTeX/BibLaTeX or AdvancedKit bibliography integration.

## Current implementation map

| Path | Responsibility |
| --- | --- |
| `internal/workspace/model.go` | Validate document nodes, references, attached fonts; escape text and export ConTeXt |
| `internal/media/store.go` | Bounded image/font storage; validate raster data and font container structure |
| `internal/app/service.go` | Shared save, source, asset, build and ZIP operations |
| `internal/build/runner.go` | Offline Podman job, exact copied resources, bounded logs and outputs |
| `web/src/persianPreset.ts` | Portable Persian/emoji setup derived from AdvancedKit |
| `web/src/FontsPanel.tsx` | Upload/attach fonts and create a separate Persian template |
| `web/src/MediaPanel.tsx` | Upload/select images and insert figures |
| `web/src/ReferencesPanel.tsx` | Edit source metadata and insert citations |

A structured build/export includes its referenced images and attached template fonts. A raw-source book includes the shared resource library because arbitrary TeX can resolve files dynamically. Do not send an unrelated image library with a structured book. Export keeps `main.tex`, `setup.tex` and `content.tex` separate.

## Verify changes

1. Run `npm --prefix web run build`, `go test -race ./...`, `go vet ./...` and relevant browser tests.
2. Compile the exact Go-generated source, not just a hand-written substitute.
3. For MCP, send complete source plus base64 assets under plain filenames. Do not assume this chat's connector credentials are available to the standalone app.
4. Inspect the engine's actual warnings and render the PDF. Check connected Persian letters, `ConTeXt Lab`, `۱۲۳۴`, footnotes, captions and `😀 👋 🌍 🚀 ✨ 💡 ❤️`.
5. State which engine/resources were tested and which runtime path remains untested. Remote MCP compilation does not validate local Podman provisioning.

The Persian starter was compiled and visually inspected with ConTeXt `2026.07.29 11:46`, AdvancedKit Vazirmatn and a representative Twemoji subset on 2026-10-27. It is not proof of every font, every emoji sequence or the full AdvancedKit output variants. Do not commit ephemeral download URLs or user credentials as test fixtures.

Add reusable, verified findings to this skill or AdvancedKit's references. Keep guesses and unverified work clearly labeled.
