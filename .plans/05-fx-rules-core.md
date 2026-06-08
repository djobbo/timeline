# Plan 05 — FX Core Rules

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md), [03](./03-fx-cop-data-slice.md), [04](./04-fx-counting-selector.md) · Blocks: 08, 09

## Goal

Implement apparatus-specific validation rules as individual Effect services orchestrated by `RuleRunner`.

## Deliverables

- [ ] `Rule` interface + per-rule `Context.Service` layers
- [ ] `RuleRunner.layerFX` — merge and run all FX rules
- [ ] Core rules listed below
- [ ] Table-driven rule fixtures

## `Rule` pattern

```ts
interface Rule {
  readonly code: string;
  check(ctx: LintContext): Effect<Diagnostic[]>;
}

interface RuleRunner {
  runAll(ctx: LintContext): Effect<Diagnostic[]>;
}
```

Each rule returns `[]` when passing. `RuleRunner` concatenates results.

## Rules (Plan 05 scope)

| Rule                    | Code                    | Logic                                              |
| ----------------------- | ----------------------- | -------------------------------------------------- |
| Duplicate               | `DUPLICATE_ELEMENT`     | same `copId` twice in routine                      |
| Partial routine         | `PARTIAL_ROUTINE`       | fewer than 8 flattened elements                    |
| Missing group           | `MISSING_GROUP`         | counting 8 full, EG I–IV not all represented       |
| Missing group (partial) | `MISSING_GROUP_PARTIAL` | <8 eligible, missing EG — warning                  |
| Dismount Group I        | `DISMOUNT_GROUP_I`      | last counting element has `elementGroup === "I"`   |
| Line segment            | `LINE_SEGMENT`          | info per `LineSegment` with `from`/`to` in context |

## Rules deferred to Plan 09

| Rule               | Code                      |
| ------------------ | ------------------------- |
| Multiple salto     | `MISSING_MULTIPLE_SALTO`  |
| Strength limit     | `STRENGTH_LIMIT`          |
| Circle/flair limit | `CIRCLE_FLAIR_LIMIT`      |
| Balance required   | `MISSING_BALANCE_ELEMENT` |

## Missing group detail

Use counting 8 elements only. Map each to `elementGroup`. FX requires I, II, III, IV.

EGR point calculation is Plan 07 — this rule only emits diagnostics.

## Dismount on FX

FX has no separate dismount group (unlike PH/SR/PB/HB). **Last counting element** = dismount for lint purposes. Must not be Group I.

## Tasks

- [ ] `RuleRunner` merges rule layers
- [ ] Implement 6 core rules
- [ ] Fixtures: one JSON routine per rule violation
- [ ] Clean pass fixture — zero diagnostics from rules

## Tests

| Fixture                  | Expected            |
| ------------------------ | ------------------- |
| `I.1` twice              | `DUPLICATE_ELEMENT` |
| 5 elements               | `PARTIAL_ROUTINE`   |
| 8 elements, all Group II | `MISSING_GROUP`     |
| counting ends with I.19  | `DISMOUNT_GROUP_I`  |
| `(NW→SW II.1)`           | `LINE_SEGMENT` info |

## Done when

- `RuleRunner.layerFX` runs in isolation with stub CoP + counting
- Ready for orchestrator wiring (Plan 08)

## References

- Art. 7.2 — four groups on FX
- `.code-of-points/FX.md` — Art. 10.2.2.2
