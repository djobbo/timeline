# Plan 11 — Package Extraction & Apparatus Dispatch

> Status: planned · Depends on: [08](./08-fx-linter-orchestrator.md) · Blocks: 12–17

## Goal

Split monorepo packages and add apparatus dispatch so PH/SR/VT/PB/HB can plug in without forking the orchestrator.

## Deliverables

- [ ] `packages/routine-core` — schemas, codec, AST
- [ ] `packages/routine-lint` — rules, CV, D-score, linter
- [ ] `packages/cop-data` — JSON + JSON Schema validator
- [ ] Apparatus dispatch in `CodeOfPoints`, `RuleRunner`, `CountingSelector`, `ConnectionBonus`
- [ ] `LintOptions.apparatus` extended enum
- [ ] Curation workflow doc

## Package split

Migrate from `packages/utils/src/`:

```
routine-core/     ElementRef, Routine, Lexer, Parser, RoutineCodec
routine-lint/     RoutineLinter, Rule*, CountingSelector, ConnectionBonus, DScore
cop-data/         fx-2025-2028.json, schema/element.json
```

Update `pnpm-workspace.yaml` and package dependencies.

## Apparatus dispatch

```ts
// Option A: match on LintOptions.apparatus inside services
// Option B: pre-composed layers per apparatus (recommended)

RoutineLinter.layerFX;
RoutineLinter.layerPH; // Plan 12
// consumer picks layer or passes apparatus to factory
```

Extend `LintOptions`:

```ts
apparatus: Schema.Literals(["FX", "PH", "SR", "VT", "PB", "HB"]);
vaultCount: Schema.optional(Schema.Literals([1, 2])); // VT only
```

## Shared vs apparatus-specific

| Component          | Shared                        | Per apparatus           |
| ------------------ | ----------------------------- | ----------------------- |
| `Routine` AST      | Sequence, Element, Connection | `LineSegment` (FX only) |
| `ElementRef`       | shape                         | group literals          |
| `CodeOfPoints`     | interface                     | JSON file + layer       |
| `CountingSelector` | interface                     | layer per event         |
| `ConnectionBonus`  | interface                     | layer per event         |
| `RuleRunner`       | pattern                       | rule set per event      |

## `cop-data` validation

- [ ] `schema/element.json` — `CopElement` shape
- [ ] `schema/vault.json` — `VaultEntry` shape (Plan 16)
- [ ] CI script validates all JSON files

## Curation workflow

1. Extract from CoP PDF section for apparatus
2. One `copId` per row (Q8/Q9 rules)
3. Tag for rules (strength, flight, etc.)
4. Add restrictions from CoP level tables
5. PR review against PDF
6. Validator pass

## Tasks

- [ ] Create packages + move code
- [ ] Fix imports across workspace
- [ ] `RoutineLinter.layerFX` alias for existing behavior
- [ ] Apparatus enum in schemas (FX path unchanged)
- [ ] JSON Schema validator script
- [ ] Update [mag-other-apparatus.md](./mag-other-apparatus.md) links

## Done when

- FX tests pass in new package layout
- Dispatch pattern documented
- Plans 12–16 can add layers independently

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md)
- [00-index.md](./00-index.md)
