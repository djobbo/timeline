# Plan 09 — FX Completeness

> Status: ready · Depends on: [08](./08-fx-linter-orchestrator.md) · Blocks: 10

## Goal

Full FX element table, remaining rules, CV edge cases, and source spans on diagnostics.

## Deliverables

- [ ] Full `fx-2025-2028.json` manual curation
- [ ] Deferred rules from Plan 05
- [ ] Expanded forbidden CV pairs (data-driven)
- [ ] Source spans on diagnostics (string path)
- [ ] `ELEMENT_RESTRICTED` per level across full table

## Full element table

Curate all FX elements from 2025–2028 CoP PDF difficulty tables:

- All groups I–IV
- Variants where CoP splits named skills (Q8)
- Tags: `strength`, `circle`, `flair`, `russian`, `multi-salto`, `balance`, CV flags
- Level restrictions from CoP

Validate: no duplicate `copId`; JSON Schema check (Plan 11).

## Additional rules

| Rule               | Code                      | Logic                                               |
| ------------------ | ------------------------- | --------------------------------------------------- |
| Multiple salto     | `MISSING_MULTIPLE_SALTO`  | senior: no `multi-salto` tag in counting 8          |
| Strength limit     | `STRENGTH_LIMIT`          | >1 `strength` tag in counting 8 (exempt I.19, I.31) |
| Circle/flair limit | `CIRCLE_FLAIR_LIMIT`      | >1 of circle/flair/russian in counting 8            |
| Balance required   | `MISSING_BALANCE_ELEMENT` | no I.61 or I.62 anywhere in routine                 |

## CV edge cases

- Complete forbidden pair list (counter saltos, turn connections) from CoP examples
- Store as `cvForbiddenPairs` in cop-data or apparatus config

## Source spans

- Lexer attaches spans to tokens
- Parser propagates to `Element`, `Connection`, `LineSegment`
- Resolve/rules map diagnostics to `span` when available
- Structured-only input: `span` omitted (OK)

## Tasks

- [ ] Curate full FX JSON (incremental PRs by group acceptable)
- [ ] Implement 4 deferred rules
- [ ] Forbidden pair data + tests
- [ ] Span propagation end-to-end
- [ ] Level restriction matrix tests (child, youth, junior, senior)

## Done when

- Representative senior routine lints with real CoP values
- All diagnostic codes in Plan 01 exercised by tests
- Ready for consumer apps (Plan 10)

## References

- `.code-of-points/en_1.1 - MAG Code of Points 2025-2028.pdf` — Section 10
- `.code-of-points/FX.md`
