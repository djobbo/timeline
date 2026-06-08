# Plan 14 — Parallel Bars (PB)

> Status: planned · Depends on: [11](./11-apparatus-package-extraction.md) · Blocks: 17

## Goal

PB linter: 8-element routine, release/flight rules, PB connection bonus.

## Deliverables

- [ ] `pb-2025-2028.json`
- [ ] `CodeOfPoints.layerPB2025`
- [ ] `CountingSelector.layerPB`
- [ ] `RuleRunner.layerPB`
- [ ] `ConnectionBonus.layerPB`
- [ ] `RoutineLinter.layerPB`
- [ ] PB test fixtures

## Element groups (CoP)

- I — Elements in support
- II — Elements starting from upper arm
- III — Long swings, flight elements
- IV — Dismounts

## Lint focus

- [ ] Four groups in counting 8
- [ ] Dismount from Group IV
- [ ] Release / flight element requirements (verify CoP)
- [ ] PB CV rules — data-driven pairs
- [ ] NG pattern

## Tasks

- [ ] Curate PB element JSON (tag `flight`, `release`)
- [ ] PB rules + CV layer
- [ ] Wire `RoutineLinter.layerPB`
- [ ] E2E PB fixture with CV

## Done when

- PB routine with connection awards lints correctly

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md) — PB section
- CoP Section 14 (PB D-score)
