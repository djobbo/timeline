import * as Schema from "effect/Schema";

export const SourceSpan = Schema.Struct({
  startLine: Schema.Number,
  startColumn: Schema.Number,
  endLine: Schema.Number,
  endColumn: Schema.Number,
});

export type SourceSpan = Schema.Schema.Type<typeof SourceSpan>;

export const spanBetween = (
  startLine: number,
  startColumn: number,
  endLine: number,
  endColumn: number,
): SourceSpan => ({
  startLine,
  startColumn,
  endLine,
  endColumn,
});
