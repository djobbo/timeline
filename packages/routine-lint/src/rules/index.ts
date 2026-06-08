import { Effect } from "effect";
import type { Diagnostic, LintContext } from "routine-core";
import { collectFloorSegments, diagnostic, resolveFloorSegments } from "routine-core";
import { STRENGTH_EXEMPT } from "../CountingSelector.ts";
import { floorSegmentContinuityRule, sameDiagonalLimitRule } from "./floorPath.ts";

export interface Rule {
  readonly code: string;
  readonly check: (ctx: LintContext) => Effect.Effect<readonly Diagnostic[]>;
}

const FX_GROUPS = ["I", "II", "III", "IV"] as const;

export const duplicateRule: Rule = {
  code: "DUPLICATE_ELEMENT",
  check: (ctx) =>
    Effect.sync(() => {
      const seen = new Map<string, number>();
      const diagnostics: Diagnostic[] = [];
      for (const el of ctx.resolved.elements) {
        const count = (seen.get(el.ref.copId) ?? 0) + 1;
        seen.set(el.ref.copId, count);
        if (count === 2) {
          diagnostics.push(
            diagnostic(
              "DUPLICATE_ELEMENT",
              "error",
              `Element ${el.ref.copId} appears more than once`,
              el.span,
            ),
          );
        }
      }
      return diagnostics;
    }),
};

export const partialRoutineRule: Rule = {
  code: "PARTIAL_ROUTINE",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus === "VT") return [];
      if (ctx.resolved.elements.length < 8) {
        return [
          diagnostic(
            "PARTIAL_ROUTINE",
            "warning",
            `Routine has ${ctx.resolved.elements.length} elements (minimum 8)`,
          ),
        ];
      }
      return [];
    }),
};

const missingGroupRule = (): Rule => ({
  code: "MISSING_GROUP",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus === "VT") return [];
      const countingGroups = new Set(ctx.counting.counting.map((c) => c.element.elementGroup));
      const missing = FX_GROUPS.filter((g) => !countingGroups.has(g));
      if (missing.length === 0) return [];

      const eligible = ctx.resolved.elements.length;
      const severity = eligible >= 8 ? "error" : "warning";
      const code = eligible >= 8 ? "MISSING_GROUP" : "MISSING_GROUP_PARTIAL";
      return missing.map((g) =>
        diagnostic(code, severity, `Element Group ${g} missing from counting 8`),
      );
    }),
});

export const missingGroupRuleFX = missingGroupRule();

export const dismountRule = (forbiddenGroup = "I"): Rule => ({
  code: "DISMOUNT_GROUP_I",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus === "VT") return [];
      const last = ctx.counting.counting.at(-1);
      if (!last) return [];
      if (last.element.elementGroup === forbiddenGroup) {
        return [
          diagnostic(
            ctx.options.apparatus === "FX" ? "DISMOUNT_GROUP_I" : "DISMOUNT_GROUP_I",
            "error",
            `Last counting element must not be from Group ${forbiddenGroup}`,
            last.element.span,
          ),
        ];
      }
      return [];
    }),
});

export const dismountGroupIVRule: Rule = {
  code: "DISMOUNT_GROUP_I",
  check: (ctx) => {
    const last = ctx.counting.counting.at(-1);
    if (!last) return Effect.succeed([]);
    if (last.element.elementGroup !== "IV") {
      return Effect.succeed([
        diagnostic(
          "DISMOUNT_GROUP_I",
          "error",
          "Last counting element must be from Group IV (dismount)",
          last.element.span,
        ),
      ]);
    }
    return Effect.succeed([]);
  },
};

export const lineSegmentRule: Rule = {
  code: "LINE_SEGMENT",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus !== "FX") return [];
      const segments = collectFloorSegments(ctx.routine);
      const { resolved } = resolveFloorSegments(segments);
      return resolved.map((segment) =>
        diagnostic(
          "LINE_SEGMENT",
          "info",
          `Floor segment ${segment.from}→${segment.to}${segment.implicitFrom ? " (implicit start)" : ""}`,
          segment.node.span,
          { from: segment.from, to: segment.to, implicitFrom: segment.implicitFrom },
        ),
      );
    }),
};

export const multipleSaltoRule: Rule = {
  code: "MISSING_MULTIPLE_SALTO",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.level !== "senior" || ctx.options.apparatus !== "FX") return [];
      const hasMulti = ctx.counting.counting.some((c) => c.element.tags.includes("multi-salto"));
      if (hasMulti) return [];
      return [
        diagnostic(
          "MISSING_MULTIPLE_SALTO",
          "error",
          "No multiple salto element in counting 8 (required for senior)",
        ),
      ];
    }),
};

export const strengthLimitRule: Rule = {
  code: "STRENGTH_LIMIT",
  check: (ctx) =>
    Effect.sync(() => {
      const strength = ctx.counting.counting.filter(
        (c) => c.element.tags.includes("strength") && !STRENGTH_EXEMPT.has(c.element.ref.copId),
      );
      if (strength.length <= 1) return [];
      return [
        diagnostic(
          "STRENGTH_LIMIT",
          "error",
          `More than one strength element in counting 8 (${strength.length})`,
        ),
      ];
    }),
};

export const circleFlairLimitRule: Rule = {
  code: "CIRCLE_FLAIR_LIMIT",
  check: (ctx) =>
    Effect.sync(() => {
      const circleFlair = ctx.counting.counting.filter((c) =>
        c.element.tags.some((t) => t === "circle" || t === "flair" || t === "russian"),
      );
      if (circleFlair.length <= 1) return [];
      return [
        diagnostic(
          "CIRCLE_FLAIR_LIMIT",
          "error",
          `More than one circle/flair/Russian in counting 8 (${circleFlair.length})`,
        ),
      ];
    }),
};

export const balanceRequiredRule: Rule = {
  code: "MISSING_BALANCE_ELEMENT",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus !== "FX") return [];
      const hasBalance = ctx.resolved.elements.some(
        (el) => el.ref.copId === "I.61" || el.ref.copId === "I.62",
      );
      if (hasBalance) return [];
      return [
        diagnostic(
          "MISSING_BALANCE_ELEMENT",
          "warning",
          "No balance element (I.61 or I.62) in routine",
        ),
      ];
    }),
};

export const vaultCountRule: Rule = {
  code: "PARTIAL_ROUTINE",
  check: (ctx) =>
    Effect.sync(() => {
      if (ctx.options.apparatus !== "VT") return [];
      const expected = ctx.options.vaultCount ?? 1;
      if (ctx.resolved.elements.length !== expected) {
        return [
          diagnostic(
            "PARTIAL_ROUTINE",
            "warning",
            `Expected ${expected} vault(s), got ${ctx.resolved.elements.length}`,
          ),
        ];
      }
      return [];
    }),
};

export const FX_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountRule("I"),
  floorSegmentContinuityRule,
  sameDiagonalLimitRule,
  lineSegmentRule,
  multipleSaltoRule,
  strengthLimitRule,
  circleFlairLimitRule,
  balanceRequiredRule,
];

export const FX_CORE_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountRule("I"),
  floorSegmentContinuityRule,
  sameDiagonalLimitRule,
  lineSegmentRule,
];

export const PH_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountGroupIVRule,
];

export const SR_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountGroupIVRule,
];

export const PB_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountGroupIVRule,
];

export const HB_RULES: readonly Rule[] = [
  duplicateRule,
  partialRoutineRule,
  missingGroupRuleFX,
  dismountGroupIVRule,
];

export const VT_RULES: readonly Rule[] = [duplicateRule, vaultCountRule];

export const runRules = (rules: readonly Rule[], ctx: LintContext) =>
  Effect.gen(function* () {
    const results: Diagnostic[] = [];
    for (const rule of rules) {
      results.push(...(yield* rule.check(ctx)));
    }
    return results;
  });
