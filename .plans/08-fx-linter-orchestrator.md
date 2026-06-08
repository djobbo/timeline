# Plan 08 — FX Linter Orchestrator

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md)–[07](./07-fx-dscore.md), [02](./02-fx-text-codec.md) optional · Blocks: 09, 10, 11

## Goal

Wire all services into `RoutineLinter` and deliver end-to-end FX lint for structured and string input.

## Deliverables

- [ ] `RoutineLinter` service
- [ ] `RoutineLinter.layer` — structured input only (no codec)
- [ ] `RoutineLinter.layerWithCodec` — includes `RoutineCodec` for `lintString`
- [ ] `buildContext` helper
- [ ] E2E integration tests

## Orchestration (locked)

```ts
lintRoutine(routine, options):
  resolved  = yield* cop.resolveRoutine(routine, options)
  counting  = yield* selector.select(resolved, options)
  ctx       = buildContext({ options, routine, resolved, counting })
  ruleDiags = yield* rules.runAll(ctx)
  cvResult  = yield* cv.compute(ctx)
  score     = yield* dscore.calculate(ctx, cvResult)
  diagnostics = merge(
    resolved.diagnostics,
    counting.diagnostics,
    ruleDiags,
    cvResult.diagnostics,
  )
  return LintReport({ diagnostics, score, context: ctx })
```

## Layer composition

```ts
// Structured-only (primary)
const RoutineLinterLive = Layer.mergeAll(
  CodeOfPoints.layerFX2025,
  CountingSelector.layerGreedy,
  ConnectionBonus.layerFX,
  DScore.layer,
  RuleRunner.layerFX,
).pipe(Layer.provideMerge(/* Rule layers */));

// With optional text input
const RoutineLinterWithCodec = RoutineLinterLive.pipe(Layer.provideMerge(RoutineCodec.layer));
```

`RoutineLinter` implementation:

- `lint` — never requires `RoutineCodec`
- `lintString` — requires `RoutineCodec` in provided layers; fails at layer build if missing

## `buildContext`

```ts
buildContext({ options, routine, resolved, counting }): LintContext
```

Immutable snapshot for rules, CV, D-score. No circular mutation.

## Error model

| Path               | On failure                                                  |
| ------------------ | ----------------------------------------------------------- |
| `lint(structured)` | always `LintReport` (diagnostics for violations)            |
| `lintString`       | `LexError` / `ParseError` Effect failure for invalid syntax |
| Partial routines   | succeed with warnings                                       |

## Tasks

- [ ] Implement `RoutineLinter` service
- [ ] `layer` vs `layerWithCodec` split
- [ ] Diagnostic merge utility
- [ ] E2E: structured routine → full `LintReport`
- [ ] E2E: string routine via `layerWithCodec`
- [ ] E2E: invalid string → parse failure

## E2E fixture (from architecture doc)

```
I.19, (NW→SW II.1+III.3), I.61
```

With senior options — assert diagnostics, counting, score shape (not necessarily final values until Plan 09 data).

## Done when

- Both entry points work
- `vp check` + `vp test` pass
- FX vertical slice complete — ready for Plan 09 completeness pass

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — Architecture Overview
