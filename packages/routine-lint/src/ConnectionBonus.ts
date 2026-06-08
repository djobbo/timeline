import { Context, Effect, Layer } from "effect";
import type {
  ConnectionAward,
  ConnectionBonusResult,
  ConnectionNode,
  CountedElement,
  CvForbiddenPair,
  LintContext,
} from "routine-core";
import { emptyConnectionBonus, isDPlus, walkRoutineNodes } from "routine-core";
import { apparatusData, fx2025 } from "cop-data";
import type { Apparatus } from "routine-core";

export const cvPoints = (
  first: CountedElement["element"]["value"],
  second: CountedElement["element"]["value"],
): number => {
  if (isDPlus(first) && (second === "B" || second === "C")) return 0.1;
  if (isDPlus(second) && (first === "B" || first === "C")) return 0.1;
  if (isDPlus(first) && isDPlus(second)) return 0.2;
  return 0;
};

const isForbidden = (
  from: CountedElement["element"],
  to: CountedElement["element"],
  pairs: readonly CvForbiddenPair[],
): boolean =>
  pairs.some(
    (p) =>
      (p.from === from.ref.copId && p.to === to.ref.copId) ||
      (p.from === to.ref.copId && p.to === from.ref.copId),
  );

const findCounted = (
  refCopId: string,
  counting: readonly CountedElement[],
): CountedElement | undefined =>
  counting.find((c) => c.inCounting8 && c.element.ref.copId === refCopId);

const processConnection = (
  connection: ConnectionNode,
  ctx: LintContext,
  forbidden: readonly CvForbiddenPair[],
): ConnectionAward[] => {
  const awards: ConnectionAward[] = [];
  const elements = connection.elements;

  for (let i = 0; i < elements.length - 1; i++) {
    const a = elements[i]!;
    const b = elements[i + 1]!;
    const countedA = findCounted(a.ref.copId, ctx.counting.counting);
    const countedB = findCounted(b.ref.copId, ctx.counting.counting);
    if (!countedA || !countedB) continue;
    if (isForbidden(countedA.element, countedB.element, forbidden)) continue;

    const points = cvPoints(countedA.element.value, countedB.element.value);
    if (points > 0) {
      awards.push({
        fromIndex: countedA.index,
        toIndex: countedB.index,
        points,
        reason: `${a.ref.copId}+${b.ref.copId}: ${countedA.element.value}+${countedB.element.value}`,
      });
    }
  }
  return awards;
};

export const computeConnectionBonus = (
  ctx: LintContext,
  forbidden: readonly CvForbiddenPair[],
): ConnectionBonusResult => {
  const awards: ConnectionAward[] = [];

  walkRoutineNodes(ctx.routine, (node) => {
    if (node._tag === "Connection") {
      awards.push(...processConnection(node, ctx, forbidden));
    }
  });

  return {
    awards,
    total: awards.reduce((sum, a) => sum + a.points, 0),
    diagnostics: [],
  };
};

export class ConnectionBonus extends Context.Service<ConnectionBonus>()(
  "routine-lint/ConnectionBonus",
  {
    make: Effect.succeed({
      compute: (ctx: LintContext) =>
        Effect.sync(() => computeConnectionBonus(ctx, fx2025.cvForbiddenPairs ?? [])),
    }),
  },
) {
  static get layerFX(): Layer.Layer<ConnectionBonus> {
    return makeConnectionBonusLayer(fx2025.cvForbiddenPairs ?? []);
  }

  static layerForApparatus(apparatus: Apparatus): Layer.Layer<ConnectionBonus> {
    const data = apparatusData[apparatus];
    return makeConnectionBonusLayer(data?.cvForbiddenPairs ?? []);
  }

  static get layerPH(): Layer.Layer<ConnectionBonus> {
    return ConnectionBonus.layerForApparatus("PH");
  }

  static get layerSR(): Layer.Layer<ConnectionBonus> {
    return ConnectionBonus.layerForApparatus("SR");
  }

  static get layerPB(): Layer.Layer<ConnectionBonus> {
    return ConnectionBonus.layerForApparatus("PB");
  }

  static get layerHB(): Layer.Layer<ConnectionBonus> {
    return ConnectionBonus.layerForApparatus("HB");
  }

  static get layerNone(): Layer.Layer<ConnectionBonus> {
    return Layer.succeed(ConnectionBonus, {
      compute: () => Effect.sync(() => emptyConnectionBonus()),
    });
  }
}

export const makeConnectionBonusLayer = (
  forbidden: readonly CvForbiddenPair[],
): Layer.Layer<ConnectionBonus> =>
  Layer.succeed(ConnectionBonus, {
    compute: (ctx) => Effect.sync(() => computeConnectionBonus(ctx, forbidden)),
  });
