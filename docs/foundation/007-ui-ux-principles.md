# 007 — User interface and experience principles

- **Status:** Accepted (basis of the current design; colours and tokens are finalised in phase B)
- **Decision date:** 2026-12-05
- **Source:** PROJECT_CONTEXT.txt sections 3 and 4, workstreams A–D in the improvement prompt

## Decision

1. **Three navigation levels that do not duplicate each other's role:**
   - Realm (vertical rail: Writing / Template / Assets / Build / Structure)
   - Stage within a realm (horizontal stage rail)
   - **One** primary action per page, with its execution status always visible.
2. **Interface and file carry the same meaning** (mapping table in 004): the user must never guess where their work is saved.
3. **A single design token set:** all colour/spacing/radius/shadow values come from `styles/tokens.css`; both themes read from one token set. Neutral paper/charcoal base, **one limited accent colour (blue)**, and colour only for selection/status/action — **not an all-green look**.
4. **Mobile-first with a standard scale:** breakpoints `640/768/1024/1280`; below that the vertical rail becomes a bottom bar + drawer; no horizontal scrolling in primary sections; touch targets ≥ 44px; `safe-area-inset` respected.
5. **RTL and Persian are built in, not bolted on:** text direction, caret behaviour in mixed typing, a document font family distinct from the UI font, correct locale for numbers/dates.
6. **Every feature has full states:** empty (guidance + action), loading, error (with fix steps, not a raw technical message), success. No browser `alert`.
7. **Accessibility is a base requirement:** full keyboard navigation, visible focus, WCAG AA contrast, focus trapped in modals, status shown with icon + text, not colour alone.

## Why

1. **The product is a "typography laboratory":** calm, precise, discoverable; content and the PDF are the focus and the interface must not shout louder than the content.
2. **Two identically shaped navigations = confusion.** Duplicating "realm" and "stage" is exactly what the current UI review shows.
3. **Disorder is the root of the current UX problem:** `app.css` with 19 scattered media queries at inconsistent breakpoints, and hard-coded colours. Without tokens, every theme or responsive change is a new risk.
4. **Mobile is not just "shrinking":** navigation, touch targets, the virtual keyboard and scrolling must be designed; the audience (a writer on a phone) is real.
5. **Drift between the interface and the files gradually turns the product into an unrelated dashboard** — against the original goal that interface and structure mean the same thing.

## Rejected alternatives

| Alternative | Why rejected |
|---|---|
| A fixed toolbar independent of the template | Tools must come from the components defined in Template so the user only sees what the template supports |
| A free colour picker instead of tokens | Everyone builds their own inconsistent theme; contrast not guaranteed |
| Mobile support "later" | Retrofitting later costs far more than preventing it |
| A single-language interface | The primary audience is Persian-speaking and the product is multilingual |

## Consequences

- Every new component must come from `components/ui` and the tokens; **new hard-coded colours/sizes are forbidden.**
- Every new feature must ship with all four states (empty/loading/error/success) and a mobile version.
- UI changes are not accepted without before/after screenshots in the PR.
- `PROJECT_CONTEXT.txt` must be revisited once the tokens are final (it currently says the palette is not final).
