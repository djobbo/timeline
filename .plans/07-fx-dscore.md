# Plan 07 — FX D-Score Calculator

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md), [04](./04-fx-counting-selector.md), [06](./06-fx-connection-bonus.md) · Blocks: 08

## Goal

Assemble full D-score breakdown: element difficulty values, Element Group Requirements (EGR), and connection bonus.

## Deliverables

- [ ] `DScore` service
- [ ] `GroupRequirements` logic (inline or sub-service)
- [ ] `DScore.layer`
- [ ] Golden D-score fixtures (DV + EGR + CV = total)

## Calculation (locked)

```
calculate(ctx, cvResult):
  counting = ctx.counting.counting

  // 1. Element difficulty values
  for each el in counting:
    difficultyPoints = el.ref.number === "?" ? 0 : VALUE_POINTS[el.value]
  elementValueTotal = sum(difficultyPoints)

  // 2. Element Group Requirements (Art. 7.2)
  for each EG in ["I","II","III","IV"]:
    best = highest-value counting element in that elementGroup
    if none: missingGroups.push(EG)
    else if best.value >= D: points = 0.5
    else if elementGroup === "I": points = 0.5   // EG I exception
    else: points = 0.3
  groupRequirementTotal = sum(awards.points)

  // 3. Connection bonus
  connectionTotal = cvResult.total

  // 4. Total
  total = elementValueTotal + groupRequirementTotal + connectionTotal
```

### EGR vs `MISSING_GROUP` diagnostic

- **Plan 05** emits `MISSING_GROUP` when a group absent from counting 8
- **Plan 07** still computes `groupRequirementResult` with `missingGroups` for breakdown display (0 points for missing)

### NG elements

In counting 8 → 0 difficulty points. Still fulfill EG if their synthetic group assignment matches (NG uses declared `group` from `II.?`).

### Out of scope

- Stick landing +0.1 (Art. 7.2.9)
- Live devaluation / MG

## Service

```ts
interface DScore {
  calculate(ctx: LintContext, cv: ConnectionBonusResult): Effect<DScoreResult>;
}
```

## Tasks

- [ ] Element value sum with NG = 0
- [ ] EGR awards per group (best element only — one award per EG)
- [ ] EG I exception (0.5 for any credited A/B/C)
- [ ] Merge into `DScoreResult`
- [ ] Golden fixtures with expected breakdown

## Test fixtures

| Routine (counting 8)          | DV           | EGR                       | CV  | Total    |
| ----------------------------- | ------------ | ------------------------- | --- | -------- |
| minimal 8 across 4 groups     | sum values   | 4×0.5 or mixed            | 0   | computed |
| all A/B/C in one group        | —            | EG I gets 0.5, others 0.3 | —   | —        |
| includes NG in counting       | NG adds 0 DV | —                         | —   | —        |
| with `II.1+III.3` in counting | —            | —                         | 0.1 | —        |

Store expected totals in `.plans/fixtures/dscore/*.json`.

## Done when

- Golden D-score files pass
- `LintReport.score` shape complete

## References

- Art. 7.2 — Element Group Requirements
- Art. 7.3 — Connection Points
- `.code-of-points/FX.md`
