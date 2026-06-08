import * as Schema from "effect/Schema";
import { Diagnostic as DiagnosticSchema } from "./Diagnostic.ts";

export const ConnectionAward = Schema.Struct({
  fromIndex: Schema.Number,
  toIndex: Schema.Number,
  points: Schema.Number,
  reason: Schema.String,
});

export type ConnectionAward = Schema.Schema.Type<typeof ConnectionAward>;

export const ConnectionBonusResult = Schema.Struct({
  awards: Schema.Array(ConnectionAward),
  total: Schema.Number,
  diagnostics: Schema.Array(DiagnosticSchema),
});

export type ConnectionBonusResult = Schema.Schema.Type<typeof ConnectionBonusResult>;

export const emptyConnectionBonus = (): ConnectionBonusResult => ({
  awards: [],
  total: 0,
  diagnostics: [],
});
