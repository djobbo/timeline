import * as Schema from "effect/Schema";
import { ResolvedElement } from "./ResolvedElement.ts";
import { Diagnostic as DiagnosticSchema } from "./Diagnostic.ts";

export const CountedElement = Schema.Struct({
  element: ResolvedElement,
  index: Schema.Number,
  difficultyPoints: Schema.Number,
  inCounting8: Schema.Boolean,
});

export type CountedElement = Schema.Schema.Type<typeof CountedElement>;

export const CountingResult = Schema.Struct({
  counting: Schema.Array(CountedElement),
  nonCounting: Schema.Array(CountedElement),
  diagnostics: Schema.Array(DiagnosticSchema),
});

export type CountingResult = Schema.Schema.Type<typeof CountingResult>;

import type { Diagnostic } from "./Diagnostic.ts";

export const makeCountingResult = (
  counting: readonly CountedElement[],
  nonCounting: readonly CountedElement[],
  diagnostics: readonly Diagnostic[] = [],
): CountingResult => ({
  counting: [...counting],
  nonCounting: [...nonCounting],
  diagnostics: [...diagnostics],
});
