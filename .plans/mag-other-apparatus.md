# MAG Routine Linter — Other Apparatus

> Status: planned · Depends on: [Plan 08](./08-fx-linter-orchestrator.md) (FX stable) · Plans: [11–17](./00-index.md) · Target: 2025–2028 MAG CoP

**Architecture patterns:** [mag-routine-linter.md](./mag-routine-linter.md) (FX source of truth)

## Scope

Extend the FX linter to the remaining five MAG events:

| Code | Apparatus      | Element groups | Counting | Plan                       |
| ---- | -------------- | -------------- | -------- | -------------------------- |
| PH   | Pommel Horse   | I–IV           | 8        | [12](./12-apparatus-ph.md) |
| SR   | Still Rings    | I–IV           | 8        | [13](./13-apparatus-sr.md) |
| VT   | Vault          | —              | 1–2      | [16](./16-apparatus-vt.md) |
| PB   | Parallel Bars  | I–IV           | 8        | [14](./14-apparatus-pb.md) |
| HB   | Horizontal Bar | I–IV           | 8        | [15](./15-apparatus-hb.md) |

**Prerequisite:** Plan 08 complete — schemas, `RoutineLinter` orchestrator, `RuleRunner` pattern, `cop-data` format.

**Package extraction:** [Plan 11](./11-apparatus-package-extraction.md) (required before 12–16)

**Consumers:** [Plan 17](./17-apparatus-consumers.md) (after apparatus layers exist)

---

## Implementation order

```
Plan 08 (FX stable)
    → Plan 11 (package extraction + dispatch)
        → Plan 12 (PH)
        → Plan 13 (SR)
        → Plan 14 (PB)  ─┐ parallel after 11
        → Plan 15 (HB)  ─┘
        → Plan 16 (VT)  — structural fork, can parallel with 12–15
    → Plan 17 (cross-apparatus CLI + UI)
```

Plans 12–15 share the 8-element model. Plan 16 (VT) is independent structurally.

---

## Shared vs apparatus-specific

```mermaid
flowchart TB
  subgraph shared
    CORE[routine-core schemas]
    LINT[RoutineLinter orchestrator]
    RUNNER[RuleRunner]
    CODEC[RoutineCodec optional]
  end

  subgraph per apparatus
    COP[cop-data JSON]
    SEL[CountingSelector layer]
    RULES[Rule set layers]
    CV[ConnectionBonus layer]
    GRAMMAR[Parser apparatus rules]
  end

  CORE --> LINT
  LINT --> RUNNER
  RUNNER --> RULES
  LINT --> SEL
  LINT --> CV
  COP --> LINT
  CODEC --> GRAMMAR
```

| Component               | Shared                              | Apparatus-specific            |
| ----------------------- | ----------------------------------- | ----------------------------- |
| `Routine` AST           | `Sequence`, `Element`, `Connection` | `LineSegment` (FX only)       |
| `ElementRef`            | `group` + `number` + `copId` shape  | Group literals, number ranges |
| `LintOptions.apparatus` | enum extended in Plan 11            | `vaultCount` for VT           |
| `CodeOfPoints`          | lookup interface                    | JSON file + layer per event   |
| `CountingSelector`      | `layerGreedy` interface             | selection rules per event     |
| `ConnectionBonus`       | compute interface                   | CV rules (VT: `layerNone`)    |
| `Rule` services         | `RuleRunner` pattern                | rule inventory per event      |
| `DScore`                | DV + EGR + CV model                 | VT uses numeric table values  |
| `RoutineCodec` grammar  | lexer primitives                    | apparatus token validation    |

---

## Apparatus summaries

### Pommel Horse (PH) — [Plan 12](./12-apparatus-ph.md)

- **Groups:** I leg swings · II circles/spindles · III handstands/travels · IV dismounts
- **Syntax:** `I.1, II.3+II.5, IV.2` (no `LineSegment`)
- **Focus:** four groups, dismount Group IV, circle/travel limits, PH CV (verify CoP)
- **Layers:** `layerPH2025`, `CountingSelector.layerPH`, `RuleRunner.layerPH`, `ConnectionBonus.layerPH`

### Still Rings (SR) — [Plan 13](./13-apparatus-sr.md)

- **Groups:** I swings/holds · II strength · III swings-to-strength · IV dismounts
- **Focus:** strength limits, swing vs strength tags, dismount Group IV, limited CV
- **Layers:** `layerSR2025`, `CountingSelector.layerSR`, `RuleRunner.layerSR`, `ConnectionBonus.layerSR`

### Vault (VT) — [Plan 16](./16-apparatus-vt.md)

- **Structurally different** — not an 8-element routine
- **Input:** vault table ID (`5.2`), optional second vault
- **D-score:** numeric table value (not A–H letters)
- **No:** `Connection`, `LineSegment`, EGR breakdown
- **Layers:** `layerVT2025`, `CountingSelector.layerVT`, `RuleRunner.layerVT`, `ConnectionBonus.layerNone`

### Parallel Bars (PB) — [Plan 14](./14-apparatus-pb.md)

- **Groups:** I support · II upper arm · III flight/swings · IV dismounts
- **Focus:** four groups, release/flight requirements, PB CV
- **Layers:** `layerPB2025`, `CountingSelector.layerPB`, `RuleRunner.layerPB`, `ConnectionBonus.layerPB`

### Horizontal Bar (HB) — [Plan 15](./15-apparatus-hb.md)

- **Groups:** I giants · II flight · III near-bar/twists · IV dismounts
- **Focus:** flight requirements, significant CV, dismount Group IV
- **Layers:** `layerHB2025`, `CountingSelector.layerHB`, `RuleRunner.layerHB`, `ConnectionBonus.layerHB`

---

## `cop-data` package structure

```
packages/cop-data/
  schema/element.json          # CopElement validation
  schema/vault.json            # VaultEntry validation (VT)
  fx-2025-2028.json            # Plan 03/09
  ph-2025-2028.json            # Plan 12
  sr-2025-2028.json            # Plan 13
  vt-2025-2028.json            # Plan 16
  pb-2025-2028.json            # Plan 14
  hb-2025-2028.json            # Plan 15
  restrictions/                # shared level enums
```

### Element entry shape (locked — Q8/Q9 from FX plan)

```ts
{
  "copId": "III.12a",
  "group": "III",
  "number": "12",
  "variant": "a",
  "name": "Double salto backward tucked",
  "value": "E",
  "elementGroup": "III",
  "tags": ["salto", "backward", "dismount-eligible"],
  "restrictions": [
    { "levels": ["child"], "reason": "Not permitted at child level" }
  ]
}
```

`variant` disambiguates named skills sharing one CoP cell. Tuck/pike/straight are **not** separate rows. NG (`II.?`) is routine syntax only — not in cop-data.

### Vault entry shape (VT-specific)

```ts
{
  "vaultId": "5.2",
  "name": "Round-off flic-flac with 2/1 turn off",
  "value": 5.2,
  "restrictions": []
}
```

---

## `LintOptions` extension (Plan 11)

```ts
const LintOptions = Schema.Struct({
  apparatus: Schema.Literals(["FX", "PH", "SR", "VT", "PB", "HB"]),
  level: Schema.String,
  cycle: Schema.optional(Schema.Literal("2025-2028")),
  vaultCount: Schema.optional(Schema.Literals([1, 2])), // VT only
});
```

Layer dispatch (recommended):

```ts
RoutineLinter.layerFX;
RoutineLinter.layerPH;
RoutineLinter.layerSR;
RoutineLinter.layerPB;
RoutineLinter.layerHB;
RoutineLinter.layerVT;
```

Consumer picks layer by `--apparatus` (Plan 17).

---

## Syntax per apparatus

| Apparatus | Elements          | Connections   | Floor segments |
| --------- | ----------------- | ------------- | -------------- |
| FX        | `I.1`             | `II.1+III.3`  | `(NW→SW …)`    |
| PH        | `I.1`             | `II.1+II.3`   | —              |
| SR        | `I.1`             | if applicable | —              |
| VT        | `5.2` or table id | —             | —              |
| PB        | `I.1`             | `III.1+III.2` | —              |
| HB        | `I.1`             | `II.1+II.3`   | —              |

VT syntax finalized in Plan 16 during vault table curation.

---

## Dependencies on FX decisions (resolved)

| Decision                                      | Impact on other apparatus                               |
| --------------------------------------------- | ------------------------------------------------------- |
| Q8 — `group` + `number` + `variant` + `copId` | All element-based apparatus share shape                 |
| Q9 — NG warning, 0 D-score, greedy priority ∞ | `II.?` on all element apparatus; VT N/A                 |
| Q9 — no multi-value rows for tuck/pike        | variant = name disambiguation only                      |
| EGR model (Art. 7.2)                          | 3 groups + dismount (IV) on PH/SR/PB/HB; FX has 4 EGs   |
| Dismount EG value = DV (non-FX)               | Plan 07 EGR logic extended per apparatus in Plans 12–15 |

---

## References

- [00-index.md](./00-index.md) — full plan index
- [mag-routine-linter.md](./mag-routine-linter.md) — FX architecture
- `.code-of-points/en_1.1 - MAG Code of Points 2025-2028.pdf` — per-apparatus D-score articles
