import { Context, Effect, Layer } from "effect";
import type {
  ConnectionBonusResult,
  CountedElement,
  DScoreResult,
  GroupRequirementAward,
  LintContext,
} from "routine-core";
import { emptyGroupRequirements, isDPlus, VALUE_POINTS } from "routine-core";

const FX_GROUPS = ["I", "II", "III", "IV"] as const;

const elementDifficultyPoints = (item: CountedElement): number =>
  item.element.ref.number === "?" ? 0 : VALUE_POINTS[item.element.value];

export const computeGroupRequirements = (
  counting: readonly CountedElement[],
): import("routine-core").GroupRequirementResult => {
  const awards: GroupRequirementAward[] = [];
  const missingGroups: string[] = [];

  for (const group of FX_GROUPS) {
    const inGroup = counting.filter((c) => c.element.elementGroup === group);
    if (inGroup.length === 0) {
      missingGroups.push(group);
      continue;
    }
    const best = inGroup.reduce((a, b) =>
      VALUE_POINTS[a.element.value] >= VALUE_POINTS[b.element.value] ? a : b,
    );
    let points: number;
    if (isDPlus(best.element.value)) {
      points = 0.5;
    } else if (group === "I") {
      points = 0.5;
    } else {
      points = 0.3;
    }
    awards.push({ elementGroup: group, element: best.element, points });
  }

  return {
    awards,
    total: awards.reduce((sum, a) => sum + a.points, 0),
    missingGroups,
  };
};

export const computeDScore = (ctx: LintContext, cv: ConnectionBonusResult): DScoreResult => {
  const counting = ctx.counting.counting;
  const elementValueTotal = counting.reduce((sum, item) => sum + elementDifficultyPoints(item), 0);
  const groupRequirements = computeGroupRequirements(counting);

  return {
    elementValues: [...counting],
    elementValueTotal,
    groupRequirements,
    connectionBonus: cv,
    total: elementValueTotal + groupRequirements.total + cv.total,
    countingIndices: counting.map((c) => c.index),
    nonCountingIndices: ctx.counting.nonCounting.map((c) => c.index),
  };
};

export const computeVaultDScore = (ctx: LintContext): DScoreResult => {
  const values = ctx.counting.counting.map((c) => {
    const vaultValue = (c.element as typeof c.element & { vaultValue?: number }).vaultValue ?? 0;
    return vaultValue;
  });
  const total =
    ctx.options.vaultCount === 2 && values.length === 2
      ? (values[0]! + values[1]!) / 2
      : (values[0] ?? 0);

  return {
    elementValues: ctx.counting.counting,
    elementValueTotal: total,
    groupRequirements: emptyGroupRequirements(),
    connectionBonus: { awards: [], total: 0, diagnostics: [] },
    total,
    countingIndices: ctx.counting.counting.map((c) => c.index),
    nonCountingIndices: ctx.counting.nonCounting.map((c) => c.index),
  };
};

export class DScore extends Context.Service<DScore>()("routine-lint/DScore", {
  make: Effect.succeed({
    calculate: (ctx: LintContext, cv: ConnectionBonusResult) =>
      Effect.sync(() => computeDScore(ctx, cv)),
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);

  static get layerVT(): Layer.Layer<DScore> {
    return Layer.succeed(DScore, {
      calculate: (ctx, _cv) => Effect.sync(() => computeVaultDScore(ctx)),
    });
  }
}
