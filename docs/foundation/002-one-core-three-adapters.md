# 002 — One core, three adapters: HTTP / CLI / MCP

- **Status:** Accepted
- **Decision date:** 2026-12-05
- **Source:** AGENTS.md ("Keep business operations in `internal/app`, with HTTP and future AI/MCP adapters calling the same operations")

## Decision

All business operations (projects, pages, tags, builds, exports) are implemented **only** in `internal/app`. The three external surfaces — **HTTP API** (today), **CLI** (terminal/CI), **MCP** (AI clients) — are **adapters over those same operations**.

## Why

1. **Avoiding three divergent implementations.** If the logic is written again in a handler, again in the CLI and again in MCP, we get three versions of "one rule" drifting apart — exactly the reason this rule was written into AGENTS.md in the first place.
2. **One place to test.** Covering `internal/app` with tests covers all three surfaces at once.
3. **Contract stability.** A UI change or a CLI change must not alter the data model; a data model change must start from a single place.
4. **AI feasibility before MCP exists.** A terminal agent can already work with just the CLI; MCP is the standard for distributing tools across clients, not the entry gate.

## Rejected alternatives

| Alternative | Why rejected |
|---|---|
| Logic inside HTTP handlers | Data access and execution become browser-only; CLI/MCP impossible |
| A separate codebase for the CLI | Two executions of one rule, with different bugs |
| A bespoke AI protocol instead of MCP | Not a standard; every AI client would have to learn it |
| Injecting raw text commands straight into the core (e.g. `exec`) | Acceptance control, confirmation, audit and testing become impossible |

## Consequences

- Every new operation is written and tested in `internal/app` first; each adapter then only needs wiring.
- CLI and MCP adapters must stay **thin**: type conversion, input validation, JSON output — not business logic.
- CLI output is stable and documented (`--json`, fixed exit codes) because its consumer is a machine (details in 008).
- Operations must also be suitable for **non-interactive execution**: no prompts, with dry-run and `--apply`.
