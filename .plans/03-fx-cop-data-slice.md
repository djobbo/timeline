# Plan 03 — FX CoP Data Slice + Resolver

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md) · Blocks: 04–09

## Goal

Hand-curate a minimal FX element table (~20 rows) and implement `CodeOfPoints` resolution.

## Deliverables

- [ ] `packages/cop-data/fx-2025-2028.json` (or `utils/src/cop-data/` until Plan 11)
- [ ] `CopElement` type matching Plan 01 + Q8
- [ ] `CodeOfPoints.layerFX2025` and `CodeOfPoints.layerStub` (tests)
- [ ] `resolveRoutine(routine, options) → ResolvedRoutine`

## `CopElement` shape

```json
{
  "copId": "III.12a",
  "group": "III",
  "number": "12",
  "variant": "a",
  "name": "Double salto backward tucked",
  "value": "E",
  "elementGroup": "III",
  "tags": ["salto", "backward", "multi-salto"],
  "restrictions": []
}
```

**Tags for slice (cover all rule categories):**

| Tag                          | Used by                                |
| ---------------------------- | -------------------------------------- |
| `strength`                   | Strength limit rule                    |
| `circle`, `flair`, `russian` | Circle/flair limit                     |
| `multi-salto`                | Senior dismount rule                   |
| `balance`                    | I.61/I.62 — opt-out of greedy counting |
| `counter-salto`              | CV forbidden pairs (Plan 06)           |
| `turn-connection-forbidden`  | CV forbidden pairs                     |

## Slice coverage (~20 elements)

| Group      | Examples                                                     | Purpose                |
| ---------- | ------------------------------------------------------------ | ---------------------- |
| I          | I.1 (strength), I.19 (exempt), I.31 (exempt), I.61 (balance) | Strength/balance       |
| II         | II.1 (B), II.38, II.? N/A in data                            | Forward acro           |
| III        | III.3 (D), III.12a                                           | Backward acro, variant |
| IV         | IV.3 (D), IV.5                                               | Turn saltos            |
| Restricted | 1–2 child-level forbidden                                    | `ELEMENT_RESTRICTED`   |

Include at least one **D+** and one **B/C** pair for CV tests (Plan 06).

## `CodeOfPoints` service

```ts
interface CodeOfPoints {
  resolveRoutine(routine: Routine, options: LintOptions): Effect<ResolvedRoutine>;
  lookup(copId: string): Effect.Option<CopElement>;
}
```

### Resolve pipeline

1. Flatten routine to `ElementRef[]` with indices
2. For each ref:
   - Run `ElementRef.validateCopId` → `COP_ID_MISMATCH` if fail
   - Lookup `copId` → `UNRECOGNIZED_ELEMENT` if miss
   - Check `restrictions` vs `options.level` → `ELEMENT_RESTRICTED`
   - NG (`number === "?"`): synthesize `ResolvedElement` with `value: "A"` placeholder, `name: "Unlisted element"`, 0 DV at score time
3. Return `ResolvedRoutine` with resolve-time diagnostics

## Tasks

- [ ] Curate JSON slice from `.code-of-points/FX.md` + PDF tables
- [ ] `CodeOfPoints.layerFX2025` loads JSON
- [ ] `CodeOfPoints.layerStub` — tiny in-memory set for unit tests
- [ ] Flatten + resolve integration test
- [ ] Duplicate `copId` in JSON fails validation at load time

## Tests

| Case                | Assert                      |
| ------------------- | --------------------------- |
| Known `I.19`        | resolved with correct value |
| Unknown `I.999`     | `UNRECOGNIZED_ELEMENT`      |
| `copId` mismatch    | `COP_ID_MISMATCH`           |
| Restricted at child | `ELEMENT_RESTRICTED`        |
| `II.?` in routine   | resolved as NG (no CoP row) |

## Done when

- Slice loads and resolves fixtures
- Stub layer usable in Plans 04–07 tests

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — Element Identity Q8/Q9
- `.code-of-points/FX.md`
