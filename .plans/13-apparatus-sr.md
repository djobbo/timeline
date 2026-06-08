# Plan 13 — Still Rings (SR)

> Status: planned · Depends on: [11](./11-apparatus-package-extraction.md) · Blocks: 17

## Goal

SR linter: 8-element routine, strength/swing categorization, dismount rules.

## Deliverables

- [ ] `sr-2025-2028.json`
- [ ] `CodeOfPoints.layerSR2025`
- [ ] `CountingSelector.layerSR`
- [ ] `RuleRunner.layerSR`
- [ ] `ConnectionBonus.layerSR` (verify CoP — likely limited)
- [ ] `RoutineLinter.layerSR`
- [ ] SR test fixtures

## Element groups (CoP)

- I — Swings and holds
- II — Strength and hold elements
- III — Swings to strength
- IV — Dismounts

## Lint focus

- [ ] Four groups in counting 8
- [ ] Dismount from Group IV
- [ ] Strength element limits (similar to FX — verify SR-specific caps)
- [ ] Swing vs strength tags in cop-data
- [ ] SR connection rules (verify CoP)
- [ ] NG pattern

## Tasks

- [ ] Curate SR element JSON
- [ ] SR-specific rules (strength limits, dismount)
- [ ] Wire layers
- [ ] E2E SR fixture

## Done when

- SR routine lints end-to-end
- Strength/dismount rules covered by tests

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md) — SR section
- CoP Section 12 (SR D-score)
