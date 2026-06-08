# Plan 10 — Consumers (CLI + Web UI)

> Status: ready · Depends on: [08](./08-fx-linter-orchestrator.md), [09](./09-fx-completeness.md) recommended · Blocks: 17

## Goal

Ship library consumers: CLI and web routine editor with live lint.

## Deliverables

- [ ] `packages/routine-cli`
- [ ] `apps/routine-editor`
- [ ] JSON Schema export of `LintReport`
- [ ] Incremental lint API for editor (permissive parser)

## CLI (`routine-cli`)

```bash
routine-lint --apparatus FX --level senior routine.txt
routine-lint --json < routine.txt
echo "I.19, II.1+III.3" | routine-lint --level senior
```

| Flag             | Purpose                  |
| ---------------- | ------------------------ |
| `--apparatus FX` | required (v1)            |
| `--level`        | required                 |
| `--json`         | `LintReport` JSON stdout |
| `--file`         | path input               |

Exit codes:

- `0` — success (warnings OK)
- `1` — parse error
- `2` — lint errors present (optional strict mode)

## Web UI (`routine-editor`)

- Text editor with routine syntax
- Live lint debounced (~300ms)
- Use `Parser.layerPermissive` + `RoutineLinter.layerWithCodec`
- Panel: D-score breakdown (DV, EGR, CV, total)
- Diagnostics list with severity + span highlight
- `LintOptions` picker: level (apparatus fixed FX in v1)

## JSON Schema export

```bash
vp run schema:lint-report   # generates lint-report.schema.json
```

From Effect `Schema` → JSON Schema for API consumers.

## Tasks

- [ ] Scaffold `routine-cli` package
- [ ] Wire `RoutineLinter.layerWithCodec`
- [ ] JSON + human-readable output formatters
- [ ] Scaffold `routine-editor` Vite app
- [ ] Editor ↔ linter integration
- [ ] Export `LintReport` JSON Schema
- [ ] README per package

## Done when

- CLI lints example routine from stdin
- Web UI shows live diagnostics for FX
- JSON Schema validates sample output

## References

- [08-fx-linter-orchestrator.md](./08-fx-linter-orchestrator.md)
- [02-fx-text-codec.md](./02-fx-text-codec.md) — permissive parser
