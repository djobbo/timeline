import { Effect } from "effect";
import type { Diagnostic, LintContext } from "routine-core";
import {
  collectFloorSegments,
  diagnostic,
  resolveFloorSegments,
  sameDiagonalStreakViolations,
} from "routine-core";
import type { Rule } from "./index.ts";

export const floorSegmentContinuityRule: Rule = {
  code: "FLOOR_SEGMENT_DISCONTINUITY",
  check: (ctx: LintContext) =>
    Effect.sync(() => {
      if (ctx.options.apparatus !== "FX") return [];
      const segments = collectFloorSegments(ctx.routine);
      if (segments.length === 0) return [];

      const { errors } = resolveFloorSegments(segments);
      return errors.map((error) => {
        switch (error.code) {
          case "FLOOR_SEGMENT_IMPLICIT_START":
            return diagnostic(error.code, "error", error.message, error.span);
          case "FLOOR_SEGMENT_DISCONTINUITY":
            return diagnostic(error.code, "error", error.message, error.span, {
              from: error.from,
              previousTo: error.previousTo,
            });
          case "FLOOR_SEGMENT_SAME_CORNER":
            return diagnostic(error.code, "error", error.message, error.span, {
              from: error.from,
              to: error.to,
            });
        }
      }) satisfies Diagnostic[];
    }),
};

export const sameDiagonalLimitRule: Rule = {
  code: "SAME_DIAGONAL_LIMIT",
  check: (ctx: LintContext) =>
    Effect.sync(() => {
      if (ctx.options.apparatus !== "FX") return [];
      const segments = collectFloorSegments(ctx.routine);
      if (segments.length === 0) return [];

      const { resolved } = resolveFloorSegments(segments);
      return sameDiagonalStreakViolations(resolved).map(({ streak, diagonal, segment }) =>
        diagnostic(
          "SAME_DIAGONAL_LIMIT",
          "error",
          `Same diagonal used ${streak} times in a row (maximum 2)`,
          segment.node.span,
          { diagonal, streak },
        ),
      );
    }),
};
