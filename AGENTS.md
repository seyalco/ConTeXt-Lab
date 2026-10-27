# ConTeXt Lab contributor guidance

The product separates author content from template design. Keep business operations in `internal/app`, with HTTP and future AI/MCP adapters calling the same operations. Keep host compilation out of the HTTP layer and never run author TeX directly on the host.

For Persian, mixed-direction text, fonts, emoji, media, reference resources or portable exports, read `skills/context-persian/SKILL.md` and the linked AdvancedKit workflow before changing setup. Add tested, reusable discoveries to those guides; do not silently depend on a developer's system fonts or local paths.

Run relevant checks for a change:

```sh
npm --prefix web run build
go test -race ./...
go vet ./...
npm --prefix web run test:e2e
```

Use the exact generated source for real-engine checks and render the resulting PDF. Distinguish passing tests with a fake runner, remote MCP engine validation, and actual local Podman verification. Do not mark AI, MCP, remote hosting or font/emoji coverage as working unless the specific capability was implemented and tested.

The default local address is http://127.0.0.1:3321. A repository skill is agent guidance in this checkout, not an automatically installed personal ChatGPT skill.

For external project migrations, read `skills/context-project-migration/SKILL.md` and `docs/project-format.md`. Template stages belong exclusively to Template Studio. Writing uses independent language entries and ordered pages.
