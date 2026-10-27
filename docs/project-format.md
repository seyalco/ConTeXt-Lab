# Standard ConTeXt Lab project, format 1

The application defines a supported project structure. StarterKit and AdvancedKit inform its separation of design, resources and language-specific content. Compatibility means a reviewed mapping of their concepts and assets; it does not mean arbitrary existing loaders are interpreted automatically.

| Location | Owns |
| --- | --- |
| `main.tex` | Selected entry/profile wrapper |
| `project.json` | Format/version, selected entry/output, entries and output profiles |
| `Setups/layout.tex` | Shared layout defaults |
| `Setups/typography.tex` | Common typography |
| `Setups/metadata.tex` | Generated document metadata |
| `Setups/components.tex` | Additional shared commands / preserved legacy setup |
| `Setups/symbols.tex`, `formulas.tex`, `metapost.tex` | Template component definitions |
| `Setups/cover.tex` | Cover presentation macro, independent of cover text |
| `Setups/references.tex` | Citation presentation setup |
| `Setups/resources.tex` | Image search directory |
| `Sources/Images`, `Sources/Fonts` | Explicit portable resource snapshot |
| `Sources/references.json` | Book reference records |
| `Languages/<entry>/Setups/language.tex` | Language, direction and language-specific typography |
| `Languages/<entry>/Sections/<page>.tex` | One content page, in the entry's reading order |
| `Languages/<entry>/Sections/cover.tex` | Cover fields passed to the design macro |
| `Variants/<entry>/<output>/main.tex` | Entry point selecting one language/profile |
| `Variants/<entry>/<output>/Setups/layout.tex` | Paper size and profile-specific layout |

Run from the export root:

```sh
context main.tex
context Variants/en/print/main.tex
```

IDs are stable filesystem-safe identifiers; page titles are Unicode metadata, not filenames. Changing titles does not break references. Language entries contain independent text, not automatic translations or synchronized bilingual columns. Resources and design are shared. Every language/output combination gets an entry point. Defining two profiles reuses content rather than copying it.

Shared setup is loaded before language setup and output layout. A profile's explicit paper size overrides earlier shared defaults. For legacy setup containing its own paper size, a blank profile size preserves that behavior until explicitly refactored. Uploaded font `file:<asset-id>.ttf` references in setup are rewritten to `file:Sources/Fonts/<asset-id>.ttf`. Raw source that dynamically chooses assets must attach them explicitly; the generator does not discover arbitrary Lua/TeX dependencies.

Formula, symbol and MetaPost components emit definitions in their respective setup files. Pages call the stable component macro; they do not copy the definition. Template code is trusted code, whereas ordinary structured author text is escaped.

`cover` and `template-cover` build targets generate cover-only wrappers, without content pages. The latter uses template cover/author defaults. Main book builds use the entry's cover fields and book author. PDFs are stored separately per target, entry and profile.

`project.json` is export metadata, not a complete editable workspace or an implemented import protocol. The canonical editable state is schema v2 `workspace.json`. v0.3 schema v1 data is migrated into an `original` entry/profile without guessing its language, preserving setup verbatim and raw or structured content. Before first save, exact v1 bytes are backed up. Unversioned Rust data and arbitrary external projects require explicit migration.


Custom cover fields are optional `fields` maps on template cover defaults and entry covers. Defaults are merged with per-entry values (including empty overrides), sorted and TeX-escaped into `\setvariables[labcover]` immediately before `\LabCover`. The template reads these variables in its design source. Keys are safe identifiers of at most 64 characters; up to 32 fields per cover and 4096 UTF-8 bytes per value. Existing fixed cover arguments remain supported.
