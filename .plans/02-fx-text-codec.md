# Plan 02 — FX Text Codec (Lexer + Parser)

> Status: ready · Depends on: [01](./01-fx-domain-schemas.md) · Blocks: 08, 09, 10

## Goal

Parse routine text into `Routine` AST and round-trip via `encode`. Migrate prototype from `packages/utils/src/index.ts` (`FX:I:1` → `I.1`).

## Deliverables

- [ ] `Lexer` service — `string → Token[]`
- [ ] `Parser` service — `Token[] → Routine`
- [ ] `RoutineCodec` service — `decode` / `encode`
- [ ] `Parser.layer` (strict) and `Parser.layerPermissive` (partial AST + collected errors)
- [ ] Golden tests; remove debug `runPromise` from index

## Lexer

### Tokens

`ElementRef`, `Plus`, `Comma`, `OpenParen`, `CloseParen`, `Arrow`, `Corner`, `Comment` (discarded), `EOF`

### Rules

| Input                  | Behavior                    |
| ---------------------- | --------------------------- |
| `I`, `II`, `III`, `IV` | Roman group (longest match) |
| `1`, `12`, `?`         | Number or NG marker         |
| `a`–`z`                | Variant suffix after number |
| `+`                    | Plus                        |
| `,`                    | Comma                       |
| `(`, `)`               | Parens                      |
| `→` or `->`            | Arrow (both accepted)       |
| `NW`, `NE`, `SW`, `SE` | Corner                      |
| `// …`                 | Line comment — skip to EOL  |
| whitespace             | skip                        |

### `ElementRef` token value

Lexer emits components; parser builds `ElementRef` + validates `copId` per Plan 01.

## Parser

### Grammar (EBNF)

```
routine      := item ("," item)*
item         := element | connection | lineSegment
element      := elemRef
connection   := elemRef ("+" elemRef)+
lineSegment  := "(" corner arrow corner item ("," item)* ")"
elemRef      := GROUP "." NUMBER variant?
variant      := "?" | LETTER
arrow        := "→" | "->"
corner       := "NW" | "NE" | "SW" | "SE"
GROUP        := "IV" | "III" | "II" | "I"    // longest-first
NUMBER       := DIGIT+ | "?"
```

**v1 restrictions:**

- `LineSegment` children: `element | connection` only (no nested segments)
- Output: root `Sequence` wrapping all top-level items
- `Connection.elements`: flat `Element[]` only

### Strict vs permissive

| Layer                    | On error                                                      |
| ------------------------ | ------------------------------------------------------------- |
| `Parser.layer`           | `Effect` failure (`ParseError` with span)                     |
| `Parser.layerPermissive` | partial AST + `ParseDiagnostic[]` appended to result metadata |

Permissive mode required for Plan 10 live editor.

### Encode format

Deterministic, no comments preserved:

```
I.19, (NW→SW II.1+III.3), I.61
```

Uses `→` (Unicode) in output. Spaces after commas optional (normalize to `, `).

## `RoutineCodec`

```ts
class RoutineCodec extends Context.Service<RoutineCodec>()("RoutineCodec", {
  // decode: string → Routine (strict)
  // encode: Routine → string
})
```

Standalone layer — not required for structured-only lint path (Plan 08).

## Migration from prototype

| Old          | New                                |
| ------------ | ---------------------------------- |
| `FX:I:1`     | `I.1` (apparatus in `LintOptions`) |
| tokens only  | full AST                           |
| no `+`       | connection nodes                   |
| paren tokens | `LineSegment`                      |

## Tasks

- [ ] Extract lexer from `packages/utils/src/index.ts`
- [ ] Implement new token patterns
- [ ] Parser → `Sequence` AST
- [ ] `stringify(routine)` for encode
- [ ] `RoutineCodec.layer` wiring Lexer + Parser
- [ ] Golden: `.plans/fixtures/codec/*.txt` → `.json` AST snapshots
- [ ] Round-trip: parse → encode → parse structural equality
- [ ] Fix `packages/utils/tests/index.test.ts`

## Tests

| Fixture                  | Assert                           |
| ------------------------ | -------------------------------- |
| `I.19, II.1+III.3, IV.3` | Sequence + Connection            |
| `(NW->SW I.5, II.3)`     | LineSegment, ASCII arrow         |
| `II.?`                   | NG ref                           |
| `III.12a`                | variant                          |
| `// note\nI.1`           | comment stripped                 |
| invalid `I`              | strict fails; permissive partial |

## Done when

- Golden tests pass
- Round-trip stable
- No side-effect `runPromise` in package entry

## References

- [mag-routine-linter.md](./mag-routine-linter.md) — Routine Syntax
