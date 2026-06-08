import * as Schema from "effect/Schema";
import { ElementRef as ElementRefSchema } from "./ElementRef.ts";
import { ElementValue } from "./ElementValue.ts";
import { SourceSpan as SourceSpanSchema } from "./SourceSpan.ts";
import type { Routine } from "./Routine.ts";
import { Routine as RoutineSchema } from "./Routine.ts";
import type { Diagnostic } from "./Diagnostic.ts";
import { Diagnostic as DiagnosticSchema } from "./Diagnostic.ts";

export const ElementRestriction = Schema.Struct({
  levels: Schema.Array(Schema.String),
  reason: Schema.String,
});

export type ElementRestriction = Schema.Schema.Type<typeof ElementRestriction>;

export const ResolvedElement = Schema.Struct({
  ref: ElementRefSchema,
  name: Schema.String,
  value: ElementValue,
  elementGroup: Schema.String,
  tags: Schema.Array(Schema.String),
  restrictions: Schema.Array(ElementRestriction),
  span: Schema.optional(SourceSpanSchema),
  index: Schema.Number,
});

export type ResolvedElement = Schema.Schema.Type<typeof ResolvedElement>;

export const ResolvedRoutine = Schema.Struct({
  routine: RoutineSchema,
  elements: Schema.Array(ResolvedElement),
  diagnostics: Schema.Array(DiagnosticSchema),
});

export type ResolvedRoutine = Schema.Schema.Type<typeof ResolvedRoutine>;

export const makeResolvedRoutine = (
  routine: Routine,
  elements: readonly ResolvedElement[],
  diagnostics: readonly Diagnostic[] = [],
): ResolvedRoutine => ({
  routine,
  elements: [...elements],
  diagnostics: [...diagnostics],
});
