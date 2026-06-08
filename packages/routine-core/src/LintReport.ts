import * as Schema from "effect/Schema";
import { Diagnostic as DiagnosticSchema, mergeDiagnostics } from "./Diagnostic.ts";
import { DScoreResult } from "./DScoreResult.ts";
import { LintContext as LintContextSchema } from "./LintContext.ts";

export const LintReport = Schema.Struct({
  diagnostics: Schema.Array(DiagnosticSchema),
  score: DScoreResult,
  context: LintContextSchema,
});

export type LintReport = Schema.Schema.Type<typeof LintReport>;

export const makeLintReport = (
  diagnostics: readonly import("./Diagnostic.ts").Diagnostic[],
  score: DScoreResult,
  context: import("./LintContext.ts").LintContext,
): LintReport => ({
  diagnostics: mergeDiagnostics(diagnostics),
  score,
  context,
});

export { mergeDiagnostics };
