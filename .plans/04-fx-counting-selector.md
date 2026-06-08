# Plan 04 — FX Counting Selector

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md), [03](./03-fx-cop-data-slice.md) · Blocks: 05–09

## Goal

Implement `CountingSelector.layerGreedy` — pick the 8 counting elements per FX rules.

## Deliverables

- [ ] `CountingSelector` service
- [ ] `layerGreedy` (v1) — document algorithm locked below
- [ ] `NON_COUNTING_ELEMENT` and `NG_ELEMENT` diagnostics
- [ ] Table-driven selection fixtures

## Algorithm (locked)

Greedy does **not** pre-filter for strength/circle limits. It picks top 8 by priority; **rules** (Plan 05) emit errors if counting 8 violates caps.

```
select(resolved, options):
  1. candidates = all resolved elements in routine order
  2. For each candidate, compute selectionPriority:
       NG (number === "?")     → Infinity
       tags includes "balance" → -1   // deprioritize I.61/I.62
       else                    → VALUE_POINTS[value]
  3. Sort candidates by (priority DESC, routine index ASC)
  4. Take first 8 → counting
  5. Remainder → nonCounting
  6. Emit NON_COUNTING_ELEMENT (info) for each non-counting listed element
  7. Emit NG_ELEMENT (warning) for each NG in counting 8
  8. If total elements < 8 → no PARTIAL_ROUTINE here (Rule handles it)
```

### Balance elements (I.61 / I.62)

Tagged `balance` in cop-data. Priority `-1` means they enter counting 8 only when fewer than 8 higher-priority elements exist — matching "may be outside counting 8".

### NG elements

Always win a counting slot when present (priority ∞). Contribute **0** difficulty points in Plan 07.

### Dismount / multi-salto

**Not** enforced in selector. Plan 05 rules check last counting element and multi-salto tag.

## Service

```ts
interface CountingSelector {
  select(resolved: ResolvedRoutine, options: LintOptions): Effect<CountingResult>;
}
```

## Tasks

- [ ] Implement `selectionPriority` helper
- [ ] `CountingSelector.layerGreedy`
- [ ] Map counting/non-counting to `CountedElement[]`
- [ ] Fixture file: `.plans/fixtures/counting/*.json`

## Test fixtures

| Routine                       | Expected counting                 |
| ----------------------------- | --------------------------------- |
| 8 elements                    | all counting                      |
| 9 elements, values A–H spread | drop lowest value                 |
| 9 + 1 NG                      | NG in, lowest listed out          |
| 7 acro + I.61 + I.62          | both balance out if 8 acro exist  |
| 6 acro + I.61                 | I.61 in counting (needs 8th slot) |

## Future

`layerOptimized` (CV-aware) — not this plan. See Plan 00 index.

## Done when

- All fixtures pass
- Algorithm documented in code matches this plan

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — CountingSelector section
- `.code-of-points/FX.md` — Art. 10.2.2.6, 10.2.2.7
