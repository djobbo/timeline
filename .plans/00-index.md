# MAG Routine Linter — Plan Index

> Master index for numbered implementation plans · Target: 2025–2028 MAG CoP · Effect v4

## Architecture (read first)

| Doc                                                | Role                                                     |
| -------------------------------------------------- | -------------------------------------------------------- |
| [mag-routine-linter.md](./mag-routine-linter.md)   | FX architecture, locked decisions, syntax, service stack |
| [mag-other-apparatus.md](./mag-other-apparatus.md) | PH, SR, VT, PB, HB overview and shared patterns          |

## FX implementation (Plans 01–10)

Execute in order. Each plan is independently testable.

| #                                    | Plan                        | Depends on | Delivers                                                          |
| ------------------------------------ | --------------------------- | ---------- | ----------------------------------------------------------------- |
| [01](./01-fx-domain-schemas.md)      | Domain schemas & types      | —          | `ElementRef`, `Routine`, `LintContext`, `LintReport`, diagnostics |
| [02](./02-fx-text-codec.md)          | Text codec (Lexer + Parser) | 01         | `RoutineCodec`, string ↔ AST, golden tests                        |
| [03](./03-fx-cop-data-slice.md)      | CoP data slice + resolver   | 01         | ~20 FX elements, `CodeOfPoints.layerFX2025`                       |
| [04](./04-fx-counting-selector.md)   | Counting selector           | 01, 03     | `CountingSelector.layerGreedy`, selection fixtures                |
| [05](./05-fx-rules-core.md)          | Core rule pipeline          | 01, 03, 04 | `RuleRunner.layerFX`, duplicate/group/dismount rules              |
| [06](./06-fx-connection-bonus.md)    | Connection bonus (CV)       | 01, 03, 04 | `ConnectionBonus.layerFX`, pairwise CV                            |
| [07](./07-fx-dscore.md)              | D-score calculator          | 01, 04, 06 | Element DV + EGR + CV + total                                     |
| [08](./08-fx-linter-orchestrator.md) | Linter orchestrator         | 01–07      | `RoutineLinter.layer` / `layerWithCodec`, E2E                     |
| [09](./09-fx-completeness.md)        | FX completeness             | 08         | Full element table, edge rules, source spans                      |
| [10](./10-consumers.md)              | CLI + web UI                | 08         | `routine-cli`, `routine-editor`, JSON schema export               |

## Other apparatus (Plans 11–17)

Requires **Plan 08** (FX linter stable). See [mag-other-apparatus.md](./mag-other-apparatus.md).

| #                                          | Plan                          | Depends on | Delivers                                            |
| ------------------------------------------ | ----------------------------- | ---------- | --------------------------------------------------- |
| [11](./11-apparatus-package-extraction.md) | Package extraction & dispatch | 08         | `routine-core`, `routine-lint`, `cop-data` packages |
| [12](./12-apparatus-ph.md)                 | Pommel Horse                  | 11         | PH data, rules, layers                              |
| [13](./13-apparatus-sr.md)                 | Still Rings                   | 11         | SR data, rules, layers                              |
| [14](./14-apparatus-pb.md)                 | Parallel Bars                 | 11         | PB data, rules, CV                                  |
| [15](./15-apparatus-hb.md)                 | Horizontal Bar                | 11         | HB data, rules, CV                                  |
| [16](./16-apparatus-vt.md)                 | Vault                         | 11         | Vault table, 1–2 vault mode                         |
| [17](./17-apparatus-consumers.md)          | Cross-apparatus consumers     | 12–16      | `--apparatus` CLI, UI picker, AA view stub          |

## Editor (Plan 18)

Requires **Plan 10** (editor exists) and **Plan 17** (all apparatus in UI).

| #                             | Plan                | Depends on | Delivers                                                          |
| ----------------------------- | ------------------- | ---------- | ----------------------------------------------------------------- |
| [18](./18-editor-timeline.md) | Routine timeline UX | 10, 17     | Visual block editor, add/reorder, element picker, AST-first model |

## Future (not numbered)

- `CountingSelector.layerOptimized` — CV-aware counting (after Plan 09 fixtures exist)
- E-score / fall annotations
- Stick-landing bonus (+0.1) — performance judgment, out of lint scope

## Package layout (target)

```
packages/
  cop-data/          # hand-curated element JSON per apparatus
  routine-core/      # schemas, AST, RoutineCodec, Lexer, Parser
  routine-lint/      # rules, CV, D-score, RoutineLinter
  routine-cli/       # CLI (Plan 10)
apps/
  routine-editor/    # web UI (Plan 10)
```

Plans 01–08 may live under `packages/utils/src/` subfolders, then split in Plan 11.

## Validation gate (every plan)

```bash
vp install
vp check
vp test
```
