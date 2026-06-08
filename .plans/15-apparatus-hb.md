# Plan 15 — Horizontal Bar (HB)

> Status: planned · Depends on: [11](./11-apparatus-package-extraction.md) · Blocks: 17

## Goal

HB linter: 8-element routine, flight elements, significant connection bonus.

## Deliverables

- [ ] `hb-2025-2028.json`
- [ ] `CodeOfPoints.layerHB2025`
- [ ] `CountingSelector.layerHB`
- [ ] `RuleRunner.layerHB`
- [ ] `ConnectionBonus.layerHB`
- [ ] `RoutineLinter.layerHB`
- [ ] HB test fixtures

## Element groups (CoP)

- I — Long hang swings
- II — Flight elements
- III — Near/bar elements, twists
- IV — Dismounts

## Lint focus

- [ ] Four groups in counting 8
- [ ] Dismount from Group IV
- [ ] Flight element requirements
- [ ] HB CV rules (often significant — verify CoP tables)
- [ ] Forbidden pairs data-driven
- [ ] NG pattern

## Tasks

- [ ] Curate HB element JSON
- [ ] HB rules + CV layer (reuse Plan 06 pairwise model)
- [ ] Wire `RoutineLinter.layerHB`
- [ ] E2E HB fixture with multi-link CV chain

## Done when

- HB routine lints with CV breakdown
- Flight/dismount rules tested

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md) — HB section
- CoP Section 15 (HB D-score)
