import * as Schema from "effect/Schema";
import { LintOptions as LintOptionsSchema } from "./LintOptions.ts";
import { Routine as RoutineSchema } from "./Routine.ts";
import { ResolvedRoutine as ResolvedRoutineSchema } from "./ResolvedElement.ts";
import { CountingResult as CountingResultSchema } from "./CountingResult.ts";

export const LintContext = Schema.Struct({
  options: LintOptionsSchema,
  routine: RoutineSchema,
  resolved: ResolvedRoutineSchema,
  counting: CountingResultSchema,
});

export type LintContext = Schema.Schema.Type<typeof LintContext>;

export const buildContext = (input: {
  options: LintContext["options"];
  routine: LintContext["routine"];
  resolved: LintContext["resolved"];
  counting: LintContext["counting"];
}): LintContext => ({
  options: input.options,
  routine: input.routine,
  resolved: input.resolved,
  counting: input.counting,
});
