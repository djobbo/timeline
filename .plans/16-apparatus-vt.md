# Plan 16 — Vault (VT)

> Status: planned · Depends on: [11](./11-apparatus-package-extraction.md) · Blocks: 17

## Goal

Vault linter — structurally different from 8-element routines. Validate vault table entries and optional second vault.

## Deliverables

- [ ] `vt-2025-2028.json` (vault table, not element groups)
- [ ] `VaultEntry` schema
- [ ] `CodeOfPoints.layerVT2025`
- [ ] `CountingSelector.layerVT`
- [ ] `RuleRunner.layerVT` (minimal)
- [ ] `ConnectionBonus.layerNone`
- [ ] `VaultCodec` or constrained `RoutineCodec` for VT
- [ ] `RoutineLinter.layerVT`

## Input model (locked)

**Option: constrained `Routine`** — max 2 `Element` nodes, no `Connection` / `LineSegment`.

```ts
// Vault notation TBD — numeric vault ID preferred
"5.2"           → vault table lookup
"5.2, 6.0"      → two-vault mode when LintOptions.vaultCount === 2
```

Alternative `ElementRef` for VT:

```ts
{ group: "VT", number: "5", variant: "2", copId: "5.2" }
// or vaultId: "5.2" as dedicated field — decide in Plan 11 schema extension
```

## `VaultEntry` shape

```json
{
  "vaultId": "5.2",
  "name": "Round-off flic-flac with 2/1 turn off",
  "value": 5.2,
  "restrictions": []
}
```

Numeric D-score — not A–H letter system.

## Lint focus

- [ ] Recognized vault entry
- [ ] Difficulty value from table
- [ ] `vaultCount: 1 | 2` in `LintOptions`
- [ ] Second vault rules (team / AA — verify CoP)
- [ ] Level restrictions on certain vaults
- [ ] No CV, no EG breakdown (VT uses different D-score model)

## D-score for VT

Separate calculator or `DScore.layerVT`:

- 1 vault: table value
- 2 vaults: best or average per competition rules (configurable)

## Tasks

- [ ] Vault table schema + slice data
- [ ] VT-specific resolve (no element groups)
- [ ] `RuleRunner.layerVT`: unrecognized, restricted, vault count
- [ ] `VaultCodec` grammar (numeric IDs)
- [ ] E2E 1-vault and 2-vault fixtures

## Done when

- Single vault returns table D-score
- Two-vault mode validates and scores per configured rule

## References

- [mag-other-apparatus.md](./mag-other-apparatus.md) — VT section
- CoP Section 13 (Vault)
