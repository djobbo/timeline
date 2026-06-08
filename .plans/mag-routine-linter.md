# MAG Routine Linter — Architecture Plan (FX)

> Status: ready for implementation · Apparatus: **FX only** (Plans 01–10) · Other apparatus: [Plans 11–17](./00-index.md) · Target: 2025–2028 MAG CoP · Effect v4

**Start here:** [00-index.md](./00-index.md) — numbered implementation plans.

## Goal

Accept a **routine** as structured data (primary) or optionally as a **text string**, and produce:

1. **D-score breakdown** — element difficulty values, Element Group Requirements (EGR), connection value (CV)
2. **Lint diagnostics** — duplicates, missing groups, level restrictions, non-counting elements, etc.
3. **Swappable pipeline** — every stage is an Effect service with alternate layers

**Design principle:** structured `Routine` is the canonical input. String tokenization is an optional adapter layer, not a prerequisite.

---

## Decisions (locked)

| Topic                      | Decision                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Primary input              | Structured `Routine` JSON/TS objects                                                 |
| Text input                 | Optional via `RoutineCodec` (Lexer + Parser) — [Plan 02](./02-fx-text-codec.md)      |
| Apparatus scope            | FX only for Plans 01–10                                                              |
| Apparatus in syntax        | Implicit when `LintOptions.apparatus` is set                                         |
| Direct connection          | `+` operator: `II.1+III.3`                                                           |
| Floor line changes         | Parentheses with corner coordinates (see [Routine Syntax](#routine-syntax))          |
| Non-counting elements      | **Info** diagnostic; excluded from D-score                                           |
| Falls                      | Out of scope (E-score; future version)                                               |
| Stick landing bonus        | Out of scope (+0.1 — performance judgment)                                           |
| Element data               | Manual curation from CoP PDF                                                         |
| Counting selector          | Greedy by priority; **swappable layer** — [Plan 04](./04-fx-counting-selector.md)    |
| Counting vs rules          | Greedy picks top 8; strength/circle caps enforced by **rules**, not pre-filter       |
| Balance (I.61/I.62)        | Deprioritized in greedy (`tags: ["balance"]`); may sit outside counting 8            |
| Competition level          | Required in `LintOptions`; **warning** if element has level restriction              |
| Partial routines           | Lint allowed; warnings for incomplete content                                        |
| Consumers                  | Library + CLI + web UI — [Plan 10](./10-consumers.md)                                |
| Element ID (Q8)            | Split fields + `copId` + optional `variant`                                          |
| `copId` validation         | Must match group/number/variant; mismatch → `COP_ID_MISMATCH`                        |
| NG elements (Q9)           | `II.?` → **warning**, **0 D-score**, **always wins greedy counting**                 |
| MG / live devaluation (Q9) | Out of scope (E-score / D-panel judgment)                                            |
| Multi-value in tables (Q9) | **No separate D-values** per variant — see [CoP research](#cop-research-multi-value) |
| Orchestrator layers        | `RoutineLinter.layer` (structured) vs `layerWithCodec` (string)                      |

---

## Routine Syntax

Apparatus is provided via `LintOptions.apparatus: "FX"`. Element references omit the apparatus prefix.

### Element reference

```
elemRef := GROUP "." NUMBER variant?
variant := [a-z]           // letter suffix, e.g. III.12a
         | "?"             // NG placeholder (unlisted element)
```

| Text      | Structured                                                              |
| --------- | ----------------------------------------------------------------------- |
| `I.1`     | `{ group: "I", number: "1", copId: "I.1" }`                             |
| `III.12a` | `{ group: "III", number: "12", variant: "a", copId: "III.12a" }`        |
| `II.?`    | `{ group: "II", number: "?", copId: "II.?" }` — NG, warning, no D-score |

`variant` is omitted when the CoP row has no letter suffix. Lookup key is always `copId`.

### Sequential elements

Comma separates routine order (not necessarily connected):

```
I.19, II.1+III.3, IV.3
```

### Direct connection (`+`)

`+` binds tighter than `,`. Used for CV-eligible direct connections:

```
II.1+III.3          → one connection pair
II.1+III.3+IV.2     → chain (II→III direct, III→IV direct)
II.1, III.3         → sequential, no CV between them
```

### Floor line changes `(CORNER→CORNER …)`

Parentheses denote a **floor segment** — a choreographic zone, not a connection. Corners use compass labels on the FX floor:

```
NW  NE
 ·───·
 │   │
 ·───·
SW  SE
```

**Syntax:**

```
(CORNER arrow CORNER element ("," element)*)
arrow := "→" | "->"
```

Examples:

```
(NW→SW I.5, II.3)              ; tumbling along south edge
(SE→NW IV.3)                   ; single element in a segment
I.19, (NW→SW II.1+III.3), IV.3 ; segment between standalone elements
```

Structured equivalent:

```ts
{ _tag: "LineSegment", from: "NW", to: "SW", elements: [...] }
```

**v1:** no nested `LineSegment` inside `LineSegment`.

**Why this split:** `+` = gymnastics connection (CV); `()` = floor choreography (lint info / future E-score hints). No ambiguity.

### Whitespace

Insignificant except inside comments. Newlines allowed. Optional `//` line comments (stripped by lexer, not in AST).

### Full example

```
// senior FX draft
I.19, (NW→SW II.1+III.3, III.8), (SE→NW IV.3+IV.5), I.61
```

With `LintOptions: { apparatus: "FX", level: "senior" }`.

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph input
    STR[Optional string]
    DATA[Structured Routine]
  end

  subgraph adapt
    CODEC[RoutineCodec]
    AST[Routine AST]
  end

  subgraph resolve
    COP[CodeOfPoints]
    EL[ResolvedRoutine]
  end

  subgraph analyze
    SEL[CountingSelector]
    RULES[RulePipeline]
    CV[ConnectionBonus]
    DS[DScore]
  end

  subgraph output
    R[LintReport]
  end

  STR --> CODEC
  DATA --> AST
  CODEC --> AST
  AST --> COP --> EL
  EL --> SEL --> RULES
  EL --> CV
  SEL --> DS
  RULES --> R
  CV --> DS
  DS --> R
```

### Service stack

| Service            | Role                          | Swappable layers                         | Plan   |
| ------------------ | ----------------------------- | ---------------------------------------- | ------ |
| `RoutineCodec`     | `string ↔ Routine` (optional) | `layer`, `layerTest`                     | 02     |
| `Lexer`            | `string → Token[]`            | `layer`                                  | 02     |
| `Parser`           | `Token[] → Routine`           | `layer`, `layerPermissive`               | 02     |
| `CodeOfPoints`     | element lookup + restrictions | `layerFX2025`, `layerStub`               | 03     |
| `CountingSelector` | pick 8 counting elements      | `layerGreedy`, `layerOptimized` (future) | 04     |
| `Rule` × N         | individual validators         | per-rule layers                          | 05, 09 |
| `RuleRunner`       | run all rules                 | `layerFX`, `layerStrict`                 | 05     |
| `ConnectionBonus`  | CV calculation                | `layerFX`                                | 06     |
| `DScore`           | DV + EGR + CV total           | `layer`                                  | 07     |
| `RoutineLinter`    | orchestrator                  | `layer`, `layerWithCodec`                | 08     |

```ts
// Structured input (primary)
const RoutineLinterLive = Layer.mergeAll(
  CodeOfPoints.layerFX2025,
  CountingSelector.layerGreedy,
  ConnectionBonus.layerFX,
  DScore.layer,
  RuleRunner.layerFX,
).pipe(Layer.provideMerge(/* individual Rule layers */));

// With optional string input
const RoutineLinterWithCodec = RoutineLinterLive.pipe(Layer.provideMerge(RoutineCodec.layer));
```

---

## Domain Model

> Full schemas: [Plan 01](./01-fx-domain-schemas.md)

### Core types (summary)

| Type              | Purpose                                                  |
| ----------------- | -------------------------------------------------------- |
| `ElementRef`      | Routine element identity (group, number, variant, copId) |
| `Routine`         | AST: `Sequence`, `Element`, `Connection`, `LineSegment`  |
| `LintOptions`     | apparatus, level, cycle                                  |
| `ResolvedElement` | CoP row + routine index                                  |
| `ResolvedRoutine` | routine + flat elements + resolve diagnostics            |
| `CountingResult`  | counting 8 + non-counting + diagnostics                  |
| `LintContext`     | snapshot for rules, CV, D-score                          |
| `LintReport`      | diagnostics + score + context                            |
| `DScoreResult`    | DV + EGR + CV breakdown                                  |

### `DScoreResult`

```ts
const DScoreResult = Schema.Struct({
  elementValues: Schema.Array(CountedElement),
  elementValueTotal: Schema.Number,
  groupRequirements: GroupRequirementResult, // Art. 7.2 EGR points
  connectionBonus: ConnectionBonusResult,
  total: Schema.Number,
  countingIndices: Schema.Array(Schema.Number),
  nonCountingIndices: Schema.Array(Schema.Number),
});
```

**EGR rules (FX, Art. 7.2):**

- Four groups I–IV required in counting 8
- D+ in counting 8 → **0.5** per group fulfilled
- A/B/C in counting 8 → **0.3** per group
- **Exception:** EG I — any credited element → **0.5** (not 0.3 for A/B/C)

### Diagnostics (summary)

| Code                      | Severity | When                                            |
| ------------------------- | -------- | ----------------------------------------------- |
| `COP_ID_MISMATCH`         | error    | copId inconsistent with components              |
| `UNRECOGNIZED_ELEMENT`    | error    | CoP lookup miss                                 |
| `DUPLICATE_ELEMENT`       | error    | same copId twice                                |
| `MISSING_GROUP`           | error    | EG missing from counting 8 (≥8 eligible)        |
| `MISSING_GROUP_PARTIAL`   | warning  | EG missing when <8 eligible                     |
| `PARTIAL_ROUTINE`         | warning  | fewer than 8 elements in routine                |
| `DISMOUNT_GROUP_I`        | error    | last counting element from Group I              |
| `MISSING_MULTIPLE_SALTO`  | error    | no multi-salto in counting 8 (senior) — Plan 09 |
| `MISSING_BALANCE_ELEMENT` | warning  | no I.61 or I.62 — Plan 09                       |
| `STRENGTH_LIMIT`          | error    | >1 strength in counting 8 — Plan 09             |
| `CIRCLE_FLAIR_LIMIT`      | error    | >1 circle/flair/Russian — Plan 09               |
| `ELEMENT_RESTRICTED`      | warning  | not allowed at level                            |
| `NON_COUNTING_ELEMENT`    | info     | excluded from counting 8                        |
| `NG_ELEMENT`              | warning  | unlisted element; 0 D-score                     |
| `LINE_SEGMENT`            | info     | floor segment metadata                          |

---

## Pipeline Highlights

### Counting selector ([Plan 04](./04-fx-counting-selector.md))

1. Sort all elements by selection priority (NG = ∞, balance = −1, else DV)
2. Tiebreak by routine order
3. Take top 8 → counting; remainder → non-counting
4. Strength/circle/dismount validated by **rules**, not pre-filtered

### Connection bonus ([Plan 06](./06-fx-connection-bonus.md))

- Pairwise CV on each `Connection` node's adjacent elements
- D+ + B/C → +0.1; D+ + D+ → +0.2
- Chain `A+B+C` awards both `(A,B)` and `(B,C)` — middle element both sides
- Forbidden pairs data-driven (counter saltos, turn connections)

### Routine linter ([Plan 08](./08-fx-linter-orchestrator.md))

```ts
class RoutineLinter extends Context.Service<RoutineLinter>()("RoutineLinter", {
  make: Effect.gen(function* () {
    const cop = yield* CodeOfPoints
    const selector = yield* CountingSelector
    const rules = yield* RuleRunner
    const cv = yield* ConnectionBonus
    const dscore = yield* DScore

    const lintRoutine = Effect.fn(function* (routine: Routine, options: LintOptions) {
      const resolved = yield* cop.resolveRoutine(routine, options)
      const counting = yield* selector.select(resolved, options)
      const ctx = buildContext({ routine, resolved, counting, options })
      const ruleDiags = yield* rules.runAll(ctx)
      const cvResult = yield* cv.compute(ctx)
      const score = yield* dscore.calculate(ctx, cvResult)
      return LintReport.make({
        diagnostics: merge(resolved, counting, ruleDiags, cvResult),
        score,
        context: ctx,
      })
    })

    return {
      lint: lintRoutine,
      lintString: Effect.fn(function* (source: string, options: LintOptions) {
        const codec = yield* RoutineCodec   // requires layerWithCodec
        const routine = yield* codec.decode(source)
        return yield* lintRoutine(routine, options)
      }),
    }
  }),
})
```

---

## Error Model

- **Parse/lex failures** — `Effect` failure (`LexError`, `ParseError`) when string input is invalid
- **Lint findings** — always `Diagnostic[]` in successful `LintReport`; pipeline does not fail on rule violations
- **Partial routines** — succeed with `PARTIAL_ROUTINE` warning

---

## Implementation Plans

FX work is split into numbered plans. Execute in order:

| Plan                                 | Title                       |
| ------------------------------------ | --------------------------- |
| [01](./01-fx-domain-schemas.md)      | Domain schemas & types      |
| [02](./02-fx-text-codec.md)          | Text codec (Lexer + Parser) |
| [03](./03-fx-cop-data-slice.md)      | CoP data slice + resolver   |
| [04](./04-fx-counting-selector.md)   | Counting selector           |
| [05](./05-fx-rules-core.md)          | Core rules                  |
| [06](./06-fx-connection-bonus.md)    | Connection bonus            |
| [07](./07-fx-dscore.md)              | D-score calculator          |
| [08](./08-fx-linter-orchestrator.md) | Linter orchestrator         |
| [09](./09-fx-completeness.md)        | FX completeness             |
| [10](./10-consumers.md)              | CLI + web UI                |

Other apparatus: [Plans 11–17](./00-index.md) · [mag-other-apparatus.md](./mag-other-apparatus.md)

---

## Effect Conventions

1. `Context.Service` + explicit `static readonly layer`
2. `yield* Service` in `Effect.gen`
3. `Layer.mergeAll` composed once at boundary
4. `layerGreedy` / `layerOptimized` naming for algorithm variants
5. `Layer.fresh` / `{ local: true }` for test isolation

---

## Element Identity (Q8)

**Locked:** split fields + `copId` + optional `variant`.

### `ElementRef` (routine input)

```ts
{ group: "III", number: "12", variant: "a", copId: "III.12a" }
{ group: "I", number: "27", copId: "I.27" }
{ group: "II", number: "?", copId: "II.?" }
```

### `CopElement` (cop-data row)

```ts
{
  "copId": "III.12a",
  "group": "III",
  "number": "12",
  "variant": "a",
  "name": "Double salto backward tucked",
  "value": "E",
  "elementGroup": "III",
  "tags": ["salto", "backward"],
  "restrictions": []
}
```

When one CoP table cell lists multiple named skills at the **same number and value**, each named skill gets its own `copId` with a letter `variant`:

| CoP cell                                      | cop-data rows                 |
| --------------------------------------------- | ----------------------------- |
| `27. Planche (2 s.). / Swallow (2 s.).`       | `I.27a`, `I.27b` — same value |
| `30. … (Keikha 1) (Keikha 2) (Keikha 5)` (PH) | `II.30a`, `II.30b`, `II.30c`  |

Tuck/pike/straight in the description does **not** get separate `copId` rows.

### Text ↔ structured

```ts
copId =
  number === "?" ? `${group}.?` : variant ? `${group}.${number}${variant}` : `${group}.${number}`;
```

---

## Q9 — NG, MG, and multi-value (locked)

### NG — unlisted element

- **Syntax:** `II.?`
- **Diagnostic:** `NG_ELEMENT` warning
- **Counting:** always in counting 8 (priority = ∞)
- **D-score:** 0 contribution
- **Distinct from** `UNRECOGNIZED_ELEMENT` (typo in listed copId)

### MG — modified element

Out of scope (D-panel / E-score judgment).

### CoP research: multi-value

**Do difficulty tables list different D-values for tuck vs pike vs straight on the same number?**

**No.**

| Pattern                                         | Same copId?                | Same D-value?               |
| ----------------------------------------------- | -------------------------- | --------------------------- |
| Body position in description (`t. or p.`)       | Yes                        | Yes                         |
| Alternative skills, same cell (Planche/Swallow) | variant disambiguates name | Yes                         |
| Live devaluation (combo stops, bent arms)       | Same ID                    | D-panel — out of lint scope |

**Conclusion:**

1. `variant` = naming disambiguation only
2. Do not model tuck/pike/straight as separate copIds
3. Do not model live devaluation
4. Separate copId rows only for genuinely distinct listed elements

### Value in D-score math

```ts
const VALUE_POINTS: Record<ElementValue, number> = {
  A: 0.1,
  B: 0.2,
  C: 0.3,
  D: 0.4,
  E: 0.5,
  F: 0.6,
  G: 0.7,
  H: 0.8,
};
```

---

## Example API

### Structured input (primary)

```ts
import { Effect } from "effect";
import { RoutineLinter, Routine } from "routine-lint";

const routine: Routine = {
  _tag: "Sequence",
  nodes: [
    { _tag: "Element", ref: { group: "I", number: "19", copId: "I.19" } },
    {
      _tag: "LineSegment",
      from: "NW",
      to: "SW",
      elements: [
        {
          _tag: "Connection",
          elements: [
            { _tag: "Element", ref: { group: "II", number: "1", copId: "II.1" } },
            { _tag: "Element", ref: { group: "III", number: "3", copId: "III.3" } },
          ],
        },
      ],
    },
    { _tag: "Element", ref: { group: "I", number: "61", copId: "I.61" } },
  ],
};

Effect.runPromise(
  RoutineLinter.lint(routine, { apparatus: "FX", level: "senior" }).pipe(
    Effect.provide(RoutineLinter.layer),
  ),
);
```

### String input (optional)

```ts
RoutineLinter.lintString("I.19, (NW→SW II.1+III.3), I.61", {
  apparatus: "FX",
  level: "senior",
}).pipe(Effect.provide(RoutineLinter.layerWithCodec));
```

---

## References

- [00-index.md](./00-index.md) — plan index
- `.code-of-points/FX.md` — FX D-score article 10.2.2
- [mag-other-apparatus.md](./mag-other-apparatus.md) — PH, SR, VT, PB, HB (Plans 11–17)
- `.repos/effect/migration/services.md` — Context.Service + Layer patterns
- `packages/utils/src/index.ts` — lexer prototype (migrate in Plan 02)
