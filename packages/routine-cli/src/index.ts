import type { Apparatus, CompetitionLevel, Diagnostic, LintReport } from "routine-core";
import { hasErrors } from "routine-core";

export type CliOptions = {
  apparatus: Apparatus;
  level: CompetitionLevel;
  json: boolean;
  vaultCount?: 1 | 2;
};

export const formatDiagnostic = (d: Diagnostic): string => {
  const loc = d.span ? ` (${d.span.startLine + 1}:${d.span.startColumn + 1})` : "";
  return `[${d.severity.toUpperCase()}] ${d.code}${loc}: ${d.message}`;
};

export const formatReport = (report: LintReport): string => {
  const lines: string[] = [];
  lines.push(`D-Score: ${report.score.total.toFixed(1)}`);
  lines.push(`  Element values: ${report.score.elementValueTotal.toFixed(1)}`);
  lines.push(`  Group requirements: ${report.score.groupRequirements.total.toFixed(1)}`);
  lines.push(`  Connection bonus: ${report.score.connectionBonus.total.toFixed(1)}`);
  lines.push("");
  if (report.diagnostics.length > 0) {
    lines.push("Diagnostics:");
    for (const d of report.diagnostics) {
      lines.push(`  ${formatDiagnostic(d)}`);
    }
  }
  return lines.join("\n");
};

export const exitCodeForReport = (report: LintReport, strict: boolean): number => {
  if (strict && hasErrors(report.diagnostics)) return 2;
  return 0;
};

export const parseApparatus = (value: string): Apparatus => {
  const upper = value.toUpperCase();
  const valid = ["FX", "PH", "SR", "VT", "PB", "HB"] as const;
  if ((valid as readonly string[]).includes(upper)) return upper as Apparatus;
  throw new Error(`Invalid apparatus: ${value}`);
};

export const parseLevel = (value: string): CompetitionLevel => {
  const lower = value.toLowerCase();
  const valid = ["senior", "junior", "youth", "child"] as const;
  if ((valid as readonly string[]).includes(lower)) return lower as CompetitionLevel;
  throw new Error(`Invalid level: ${value}`);
};
