import * as Schema from "effect/Schema";

export const Apparatus = Schema.Literals(["FX", "PH", "SR", "VT", "PB", "HB"] as const);
export type Apparatus = Schema.Schema.Type<typeof Apparatus>;

export const CompetitionLevel = Schema.Literals(["senior", "junior", "youth", "child"] as const);
export type CompetitionLevel = Schema.Schema.Type<typeof CompetitionLevel>;

export const LintOptions = Schema.Struct({
  apparatus: Apparatus,
  level: CompetitionLevel,
  cycle: Schema.optional(Schema.Literal("2025-2028")),
  vaultCount: Schema.optional(Schema.Literals([1, 2] as const)),
});

export type LintOptions = Schema.Schema.Type<typeof LintOptions>;

export const fxOptions = (level: CompetitionLevel): LintOptions => ({
  apparatus: "FX",
  level,
  cycle: "2025-2028",
});

export const apparatusOptions = (
  apparatus: Apparatus,
  level: CompetitionLevel,
  vaultCount?: 1 | 2,
): LintOptions => ({
  apparatus,
  level,
  cycle: "2025-2028",
  ...(vaultCount !== undefined ? { vaultCount } : {}),
});
