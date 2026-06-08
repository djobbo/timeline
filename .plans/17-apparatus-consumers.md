# Plan 17 — Cross-Apparatus Consumers

> Status: planned · Depends on: [10](./10-consumers.md), [12](./12-apparatus-ph.md)–[16](./16-apparatus-vt.md)

## Goal

Extend CLI and web UI for all six MAG apparatus.

## Deliverables

- [ ] CLI `--apparatus FX|PH|SR|VT|PB|HB`
- [ ] Web UI apparatus picker
- [ ] Layer selection per apparatus in consumers
- [ ] All-around session stub (lint 6 routines)
- [ ] Updated docs

## CLI

```bash
routine-lint --apparatus PH --level senior ph-routine.txt
routine-lint --apparatus VT --level senior --vault-count 2 "5.2, 6.0"
```

Map `--apparatus` → correct `RoutineLinter.layer*`:

| Apparatus | Layer                        |
| --------- | ---------------------------- |
| FX        | `layerFX` / `layerWithCodec` |
| PH        | `layerPH`                    |
| SR        | `layerSR`                    |
| PB        | `layerPB`                    |
| HB        | `layerHB`                    |
| VT        | `layerVT`                    |

## Web UI

- Apparatus tabs or dropdown
- Syntax hints per apparatus (hide `LineSegment` for non-FX)
- VT mode: 1–2 vault inputs, no connection editor
- D-score panel adapts (EGR hidden for VT)

## All-around stub

```ts
lintAllAround(routines: Record<Apparatus, Routine>, options): Effect<LintReport[]>
```

Future: combined session view — not full AA scoring.

## Tasks

- [ ] CLI apparatus dispatch
- [ ] UI apparatus picker + layer wiring
- [ ] Per-apparatus example routines in docs
- [ ] Integration test: one fixture per apparatus
- [ ] README update for full MAG support

## Done when

- User can lint any apparatus from CLI and UI
- All apparatus integration tests pass

## References

- [10-consumers.md](./10-consumers.md)
- [mag-other-apparatus.md](./mag-other-apparatus.md)
- [00-index.md](./00-index.md)
