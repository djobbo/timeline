import * as Schema from "effect/Schema";
import type { SourceSpan } from "./SourceSpan.ts";
import { SourceSpan as SourceSpanSchema } from "./SourceSpan.ts";

export const DiagnosticSeverity = Schema.Literals(["error", "warning", "info"] as const);
export type DiagnosticSeverity = Schema.Schema.Type<typeof DiagnosticSeverity>;

export const Diagnostic = Schema.Struct({
  code: Schema.String,
  severity: DiagnosticSeverity,
  message: Schema.String,
  span: Schema.optional(SourceSpanSchema),
  context: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
});

export type Diagnostic = Schema.Schema.Type<typeof Diagnostic>;

export const diagnostic = (
  code: string,
  severity: DiagnosticSeverity,
  message: string,
  span?: SourceSpan,
  context?: Record<string, unknown>,
): Diagnostic => ({
  code,
  severity,
  message,
  ...(span !== undefined ? { span } : {}),
  ...(context !== undefined ? { context } : {}),
});

export const mergeDiagnostics = (...sources: readonly (readonly Diagnostic[])[]): Diagnostic[] =>
  sources.flatMap((source) => [...source]);

export const hasErrors = (diagnostics: readonly Diagnostic[]): boolean =>
  diagnostics.some((d) => d.severity === "error");
