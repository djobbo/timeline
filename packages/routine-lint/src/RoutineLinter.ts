import { Context, Effect, Layer } from "effect";
import type { LintOptions, LintReport, ResolvedRoutine, Routine } from "routine-core";
import { buildContext, makeLintReport, mergeDiagnostics, RoutineCodec } from "routine-core";
import { CodeOfPoints, VaultCodeOfPoints, VaultCodeOfPointsLayerVT2025 } from "./CodeOfPoints.ts";
import { CountingSelector } from "./CountingSelector.ts";
import { ConnectionBonus } from "./ConnectionBonus.ts";
import { DScore } from "./DScore.ts";
import { RuleRunner } from "./RuleRunner.ts";

const makeLinter = (
  resolve: (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
) =>
  Effect.gen(function* () {
    const selector = yield* CountingSelector;
    const rules = yield* RuleRunner;
    const cv = yield* ConnectionBonus;
    const dscore = yield* DScore;

    const lintRoutine = Effect.fn(function* (routine: Routine, options: LintOptions) {
      const resolved = yield* resolve(routine, options);
      const counting = yield* selector.select(resolved, options);
      const ctx = buildContext({ options, routine, resolved, counting });
      const ruleDiags = yield* rules.runAll(ctx);
      const cvResult = yield* cv.compute(ctx);
      const score = yield* dscore.calculate(ctx, cvResult);
      return makeLintReport(
        mergeDiagnostics(
          resolved.diagnostics,
          counting.diagnostics,
          ruleDiags,
          cvResult.diagnostics,
        ),
        score,
        ctx,
      );
    });

    return {
      lint: lintRoutine,
      lintString: Effect.fn(function* (source: string, options: LintOptions) {
        const codec = yield* RoutineCodec;
        const routine = yield* codec.decode(source);
        return yield* lintRoutine(routine, options);
      }),
    } as const;
  });

const fxResolve = (routine: Routine, options: LintOptions) =>
  Effect.gen(function* () {
    const cop = yield* CodeOfPoints;
    return yield* cop.resolveRoutine(routine, options);
  });

const vtResolve = (routine: Routine, options: LintOptions) =>
  Effect.gen(function* () {
    const cop = yield* VaultCodeOfPoints;
    return yield* cop.resolveRoutine(routine, options);
  });

const fxDeps = Layer.mergeAll(
  CodeOfPoints.layerFX2025,
  CountingSelector.layerGreedy,
  ConnectionBonus.layerFX,
  DScore.layer,
  RuleRunner.layerFX,
);

const phDeps = Layer.mergeAll(
  CodeOfPoints.layerPH2025,
  CountingSelector.layerPH,
  ConnectionBonus.layerPH,
  DScore.layer,
  RuleRunner.layerPH,
);

const srDeps = Layer.mergeAll(
  CodeOfPoints.layerSR2025,
  CountingSelector.layerSR,
  ConnectionBonus.layerSR,
  DScore.layer,
  RuleRunner.layerSR,
);

const pbDeps = Layer.mergeAll(
  CodeOfPoints.layerPB2025,
  CountingSelector.layerPB,
  ConnectionBonus.layerPB,
  DScore.layer,
  RuleRunner.layerPB,
);

const hbDeps = Layer.mergeAll(
  CodeOfPoints.layerHB2025,
  CountingSelector.layerHB,
  ConnectionBonus.layerHB,
  DScore.layer,
  RuleRunner.layerHB,
);

const vtDeps = Layer.mergeAll(
  VaultCodeOfPointsLayerVT2025,
  CountingSelector.layerVT,
  ConnectionBonus.layerNone,
  DScore.layerVT,
  RuleRunner.layerVT,
);

export class RoutineLinter extends Context.Service<RoutineLinter>()("routine-lint/RoutineLinter", {
  make: makeLinter(
    fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  ),
}) {}

const linterLayer = (
  resolve: (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  deps: Layer.Layer<never>,
) =>
  Layer.effect(
    RoutineLinter,
    makeLinter(
      resolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
    ),
  ).pipe(Layer.provideMerge(deps));

const fxLinterLayer = linterLayer(
  fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  fxDeps,
);
const phLinterLayer = linterLayer(
  fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  phDeps,
);
const srLinterLayer = linterLayer(
  fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  srDeps,
);
const pbLinterLayer = linterLayer(
  fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  pbDeps,
);
const hbLinterLayer = linterLayer(
  fxResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  hbDeps,
);
const vtLinterLayer = linterLayer(
  vtResolve as (routine: Routine, options: LintOptions) => Effect.Effect<ResolvedRoutine>,
  vtDeps,
);

const fxLayer = Layer.mergeAll(fxDeps, fxLinterLayer);
const fxLayerWithCodec = Layer.mergeAll(fxLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(fxDeps),
);
const phLayer = Layer.mergeAll(phDeps, phLinterLayer);
const phLayerWithCodec = Layer.mergeAll(phLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(phDeps),
);
const srLayer = Layer.mergeAll(srDeps, srLinterLayer);
const srLayerWithCodec = Layer.mergeAll(srLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(srDeps),
);
const pbLayer = Layer.mergeAll(pbDeps, pbLinterLayer);
const pbLayerWithCodec = Layer.mergeAll(pbLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(pbDeps),
);
const hbLayer = Layer.mergeAll(hbDeps, hbLinterLayer);
const hbLayerWithCodec = Layer.mergeAll(hbLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(hbDeps),
);
const vtLayer = Layer.mergeAll(vtDeps, vtLinterLayer);
const vtLayerWithCodec = Layer.mergeAll(vtLinterLayer, RoutineCodec.layer).pipe(
  Layer.provideMerge(vtDeps),
);

export const layerForApparatus = (apparatus: LintOptions["apparatus"]) => {
  switch (apparatus) {
    case "FX":
      return fxLayer;
    case "PH":
      return phLayer;
    case "SR":
      return srLayer;
    case "PB":
      return pbLayer;
    case "HB":
      return hbLayer;
    case "VT":
      return vtLayer;
  }
};

export const layerWithCodecForApparatus = (apparatus: LintOptions["apparatus"]) => {
  switch (apparatus) {
    case "FX":
      return fxLayerWithCodec;
    case "PH":
      return phLayerWithCodec;
    case "SR":
      return srLayerWithCodec;
    case "PB":
      return pbLayerWithCodec;
    case "HB":
      return hbLayerWithCodec;
    case "VT":
      return vtLayerWithCodec;
  }
};

export const runLintString = (source: string, options: LintOptions): Promise<LintReport> => {
  const layer = layerWithCodecForApparatus(options.apparatus) as Layer.Layer<
    RoutineLinter | RoutineCodec
  >;
  return Effect.runPromise(
    Effect.gen(function* () {
      const linter = yield* RoutineLinter;
      return yield* linter.lintString(source, options);
    }).pipe(Effect.provide(layer)) as Effect.Effect<LintReport, never, never>,
  );
};

export const lintStringFx = (source: string, options: LintOptions) =>
  Effect.gen(function* () {
    const linter = yield* RoutineLinter;
    return yield* linter.lintString(source, options);
  });

export const lintRoutineFx = (routine: Routine, options: LintOptions) =>
  Effect.gen(function* () {
    const linter = yield* RoutineLinter;
    return yield* linter.lint(routine, options);
  });

export const lintAllAround = (
  routines: Partial<Record<LintOptions["apparatus"], Routine>>,
  level: LintOptions["level"],
) =>
  Effect.gen(function* () {
    const linter = yield* RoutineLinter;
    const reports: LintReport[] = [];
    for (const [apparatus, routine] of Object.entries(routines) as [
      LintOptions["apparatus"],
      Routine,
    ][]) {
      if (!routine) continue;
      const options: LintOptions = {
        apparatus,
        level,
        cycle: "2025-2028",
        ...(apparatus === "VT" ? { vaultCount: 1 as const } : {}),
      };
      reports.push(yield* linter.lint(routine, options));
    }
    return reports;
  });
