# Plan 01 — FX Domain Schemas & Types

> Status: ready · Depends on: — · Blocks: all FX plans

## Goal

Define every shared type the pipeline needs before any service implementation. No lint logic yet — schemas and constructors only.

## Deliverables

- [ ] Schema modules under `packages/utils/src/routine-core/` (or `routine-core/` after Plan 11)
- [ ] Exported types + `Schema` decoders/encoders
- [ ] Unit tests: round-trip encode/decode for fixtures

## Schemas

### `ElementValue`

```ts
const ElementValue = Schema.Literals(["A", "B", "C", "D", "E", "F", "G", "H"]);
// I, J added when curating PH tables (Plan 12+)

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

### `SourceSpan`

```ts
const SourceSpan = Schema.Struct({
  startLine: Schema.Number,
  startColumn: Schema.Number,
  endLine: Schema.Number,
  endColumn: Schema.Number,
});
```

### `ElementRef`

```ts
const ElementRef = Schema.Struct({
  group: Schema.String, // "I" | "II" | "III" | "IV" (FX)
  number: Schema.String, // "1", "12", "?", …
  variant: Schema.optional(Schema.String), // "a", "b", …
  copId: Schema.String, // canonical lookup key
});
```

**`copId` validation (locked):** when all fields present, `copId` must equal:

```ts
number === "?" ? `${group}.?` : variant ? `${group}.${number}${variant}` : `${group}.${number}`;
```

Mismatch → `COP_ID_MISMATCH` diagnostic at resolve time (Plan 03). Apparatus comes from `LintOptions`, not `ElementRef`.

**Field semantics:**

- `group` — notation group (roman numeral in syntax)
- `elementGroup` on `ResolvedElement` — CoP EG column (usually same as `group` on FX)

### `Routine` AST

```ts
type Corner = "NW" | "NE" | "SW" | "SE";

type RoutineNode =
  | { readonly _tag: "Element"; readonly ref: ElementRef; readonly span?: SourceSpan }
  | { readonly _tag: "Connection"; readonly elements: readonly Element[] } // flat Element leaves only
  | {
      readonly _tag: "LineSegment";
      readonly from: Corner;
      readonly to: Corner;
      readonly elements: readonly RoutineNode[];
    } // v1: no nested LineSegment
  | { readonly _tag: "Sequence"; readonly nodes: readonly RoutineNode[] };

type Routine = Extract<RoutineNode, { _tag: "Sequence" }>;
```

**Parser contract (Plan 02):** comma-separated top-level items always wrap in a root `Sequence`. `Connection` children are `Element` nodes only (not nested `Connection`).

### `LintOptions`

```ts
const LintOptions = Schema.Struct({
  apparatus: Schema.Literal("FX"),
  level: Schema.Literals(["senior", "junior", "youth", "child"]),
  cycle: Schema.optional(Schema.Literal("2025-2028")),
});
```

### `ElementRestriction` / `ResolvedElement`

```ts
const ElementRestriction = Schema.Struct({
  levels: Schema.Array(Schema.String),
  reason: Schema.String,
});

const ResolvedElement = Schema.Struct({
  ref: ElementRef,
  name: Schema.String,
  value: ElementValue,
  elementGroup: Schema.String,
  tags: Schema.Array(Schema.String),
  restrictions: Schema.Array(ElementRestriction),
  span: Schema.optional(SourceSpan),
  index: Schema.Number, // position in flattened routine order
});
```

### `ResolvedRoutine`

```ts
const ResolvedRoutine = Schema.Struct({
  routine: Routine,
  elements: Schema.Array(ResolvedElement), // flat performance order
  diagnostics: Schema.Array(Diagnostic), // resolve-time only
});
```

Flattening walks `Sequence` → `LineSegment` → `Connection` in document order; `Connection` expands to individual elements for indexing.

### `Diagnostic`

```ts
const Diagnostic = Schema.Struct({
  code: Schema.String,
  severity: Schema.Literals(["error", "warning", "info"]),
  message: Schema.String,
  span: Schema.optional(SourceSpan),
  context: Schema.optional(Schema.Record({ key: Schema.String, value: Schema.Unknown })),
});
```

| Code                      | Severity | When                                                 |
| ------------------------- | -------- | ---------------------------------------------------- |
| `COP_ID_MISMATCH`         | error    | `copId` inconsistent with group/number/variant       |
| `UNRECOGNIZED_ELEMENT`    | error    | CoP lookup miss                                      |
| `DUPLICATE_ELEMENT`       | error    | same `copId` twice for difficulty                    |
| `MISSING_GROUP`           | error    | EG missing from counting 8 when ≥8 eligible elements |
| `MISSING_GROUP_PARTIAL`   | warning  | EG missing when routine has <8 eligible elements     |
| `PARTIAL_ROUTINE`         | warning  | fewer than 8 elements in routine                     |
| `DISMOUNT_GROUP_I`        | error    | last counting element from Group I                   |
| `MISSING_MULTIPLE_SALTO`  | error    | no multi-salto in counting 8 (senior)                |
| `MISSING_BALANCE_ELEMENT` | warning  | no I.61 or I.62 in routine                           |
| `STRENGTH_LIMIT`          | error    | >1 strength element in counting 8                    |
| `CIRCLE_FLAIR_LIMIT`      | error    | >1 circle/flair/Russian in counting 8                |
| `ELEMENT_RESTRICTED`      | warning  | element not allowed at `LintOptions.level`           |
| `NON_COUNTING_ELEMENT`    | info     | performed but excluded from counting 8               |
| `NG_ELEMENT`              | warning  | `II.?` — D-panel assigns value                       |
| `LINE_SEGMENT`            | info     | floor segment metadata (`from`/`to` in context)      |

### `CountingResult`

```ts
const CountedElement = Schema.Struct({
  element: ResolvedElement,
  index: Schema.Number,
  difficultyPoints: Schema.Number, // 0 for NG
  inCounting8: Schema.Boolean,
});

const CountingResult = Schema.Struct({
  counting: Schema.Array(CountedElement), // up to 8, routine order within subset
  nonCounting: Schema.Array(CountedElement),
  diagnostics: Schema.Array(Diagnostic),
});
```

### `ConnectionBonusResult`

```ts
const ConnectionAward = Schema.Struct({
  fromIndex: Schema.Number,
  toIndex: Schema.Number,
  points: Schema.Number, // 0.1 or 0.2
  reason: Schema.String,
});

const ConnectionBonusResult = Schema.Struct({
  awards: Schema.Array(ConnectionAward),
  total: Schema.Number,
  diagnostics: Schema.Array(Diagnostic),
});
```

### `GroupRequirementResult`

```ts
const GroupRequirementAward = Schema.Struct({
  elementGroup: Schema.String, // "I" | "II" | "III" | "IV"
  element: ResolvedElement,
  points: Schema.Number, // 0.5 (D+) or 0.3 (A/B/C); EG I exception → 0.5
});

const GroupRequirementResult = Schema.Struct({
  awards: Schema.Array(GroupRequirementAward),
  total: Schema.Number,
  missingGroups: Schema.Array(Schema.String),
});
```

**EGR rules (Art. 7.2, FX):**

- All four groups must appear in counting 8
- D+ element in counting 8 → **0.5** per group fulfilled
- A/B/C in counting 8 → **0.3** per group
- **Exception:** EG I on any apparatus — any credited element → **0.5** (not 0.3 for A/B/C)

### `DScoreResult`

```ts
const DScoreResult = Schema.Struct({
  elementValues: Schema.Array(CountedElement),
  elementValueTotal: Schema.Number,
  groupRequirements: GroupRequirementResult,
  connectionBonus: ConnectionBonusResult,
  total: Schema.Number,
  countingIndices: Schema.Array(Schema.Number),
  nonCountingIndices: Schema.Array(Schema.Number),
});
```

**Out of scope:** stick-landing bonus (+0.1) — performance judgment at competition.

### `LintContext`

```ts
const LintContext = Schema.Struct({
  options: LintOptions,
  routine: Routine,
  resolved: ResolvedRoutine,
  counting: CountingResult,
});
```

Built after resolve + counting; passed to rules, CV, and D-score.

### `LintReport`

```ts
const LintReport = Schema.Struct({
  diagnostics: Schema.Array(Diagnostic), // merged: resolve + counting + rules + CV
  score: DScoreResult,
  context: LintContext,
});
```

## Tasks

- [ ] Implement all schemas with Effect `Schema`
- [ ] `Routine.flattenElements(routine): Element[]` helper with stable indices
- [ ] `ElementRef.validateCopId(ref): Diagnostic | null`
- [ ] `LintReport.mergeDiagnostics(...sources)` utility
- [ ] Golden JSON fixtures: minimal `Routine`, `LintReport` shell
- [ ] Remove stale `fn()` test dependency (placeholder test for schema exports)

## Tests

| Case                     | Assert                                             |
| ------------------------ | -------------------------------------------------- |
| `ElementRef` round-trip  | encode/decode preserves fields                     |
| `copId` validation       | mismatch detected                                  |
| `Routine` nested fixture | flatten order: Sequence → LineSegment → Connection |
| `DScoreResult` shell     | schema accepts full breakdown shape                |

## Done when

- All types exported from `routine-core`
- `vp check` and `vp test` pass
- Plan 02+ can import schemas without circular deps

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — syntax, Q8/Q9
- `.code-of-points/FX.md` — Art. 10.2.2
- Art. 7.2 — Element Group Requirements
