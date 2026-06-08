# Plan 12 — Pommel Horse (PH)

> Status: planned · Depends on: [11](./11-apparatus-package-extraction.md) · Blocks: 17

## Goal

PH linter: 8-element routine, four groups, PH-specific rules and data.

## Deliverables

- [ ] `ph-2025-2028.json`
- [ ] `CodeOfPoints.layerPH2025`
- [ ] `CountingSelector.layerPH`
- [ ] `RuleRunner.layerPH`
- [ ] `ConnectionBonus.layerPH` or `layerNone` (verify CoP CV)
- [ ] `RoutineLinter.layerPH`
- [ ] PH test fixtures

## Syntax

Same as FX without floor segments:

```
I.1, II.3+II.5, IV.2
```

Parser validates PH group literals (I–IV).

## Element groups (CoP)

- I — Leg swings and scissors
- II — Circles and spindles
- III — Handstands and travels
- IV — Dismounts

## Lint focus

- [ ] Four groups in counting 8
- [ ] Dismount from Group IV (last counting element)
- [ ] Circle/flair repetition limits
- [ ] Travel requirements (verify CoP Art. for PH)
- [ ] PH CV rules if applicable (data-driven)
- [ ] NG (`II.?`) — same as FX

## Counting selector

Reuse greedy algorithm; PH-specific tags for deprioritization if needed (verify CoP).

## Tasks

- [ ] Curate PH element JSON
- [ ] PH rule services
- [ ] Wire layers
- [ ] E2E PH routine fixture
- [ ] Document PH-specific diagnostics (extend Plan 01 table as needed)

## Done when

- PH routine lints with D-score breakdown
- Tests pass in CI

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md) — PH section
- CoP Section 11 (PH D-score)
