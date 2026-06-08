# Plan 06 — FX Connection Bonus (CV)

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md), [03](./03-fx-cop-data-slice.md), [04](./04-fx-counting-selector.md) · Blocks: 07, 08

## Goal

Compute connection value (CV) for directly connected element pairs on FX.

## Deliverables

- [ ] `ConnectionBonus.layerFX`
- [ ] Pairwise CV from `Connection` AST nodes
- [ ] Data-driven forbidden pairs in cop-data or `cv-rules.json`
- [ ] `ConnectionBonusResult` per Plan 01

## Algorithm (locked)

```
compute(ctx):
  awards = []
  for each Connection node in routine tree:
    elements = connection.elements mapped to resolved indices
    for each adjacent pair (A, B) in elements:
      if A not in counting 8 or B not in counting 8: skip
      if forbiddenPair(A, B): skip
      points = cvPoints(A.value, B.value)  // see table below
      if points > 0: awards.push({ fromIndex, toIndex, points })
  total = sum(awards.points)
```

### CV points table (FX Art. 10.2.2.5)

| First value | Second value | Points |
| ----------- | ------------ | ------ |
| D+          | B or C       | 0.1    |
| D+          | D+           | 0.2    |
| else        | —            | 0      |

`D+` = D, E, F, G, or H.

### Both sides of one element

Chain `A+B+C` evaluates pairs `(A,B)` and `(B,C)`. Middle element B can receive CV on both sides — two awards if both pairs qualify.

### Forbidden pairs (data-driven)

Store in cop-data tags or separate config:

| Rule                 | Detection                                                        |
| -------------------- | ---------------------------------------------------------------- |
| Counter salto        | both tags include `counter-salto` pattern, or explicit pair list |
| Single salto + turns | `turn-connection-forbidden` tag + explicit pairs                 |

Start with explicit `forbiddenPairs: [{ from: "III.x", to: "II.y" }]` in slice data; generalize in Plan 09.

### LineSegment connections

`Connection` nodes inside `LineSegment` use the same pairwise logic. Sequential elements across segment boundary (comma, not `+`) — **no CV**.

### Out of scope

- Falls breaking CV (E-score / live judgment)
- CV for non-direct connections (comma-separated)

## Service

```ts
interface ConnectionBonus {
  compute(ctx: LintContext): Effect<ConnectionBonusResult>;
}
```

## Tasks

- [ ] Walk AST for `Connection` nodes
- [ ] Map elements to flat indices via `ctx.resolved.elements`
- [ ] Implement `cvPoints(v1, v2)`
- [ ] Load forbidden pairs from cop-data slice
- [ ] Fixtures: D+/B/C, D+/D+, chain double-sided, forbidden counter

## Test fixtures

| Routine                       | Expected CV     |
| ----------------------------- | --------------- |
| `II.1+III.3` (B+D)            | 0.1             |
| `III.3+III.12a` (D+E)         | 0.2             |
| `II.1+III.3+IV.3` (B+D+D)     | 0.1 + 0.2 = 0.3 |
| counter pair from data        | 0               |
| one element not in counting 8 | 0 for that pair |

## Done when

- CV fixtures pass
- `ConnectionBonusResult` feeds Plan 07

## References

- `.code-of-points/FX.md` — Art. 10.2.2.5
- Art. 7.3 — connection points
