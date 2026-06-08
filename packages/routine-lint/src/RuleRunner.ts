import { Context, Effect, Layer } from "effect";
import type { LintContext } from "routine-core";
import {
  FX_CORE_RULES,
  FX_RULES,
  HB_RULES,
  PB_RULES,
  PH_RULES,
  runRules,
  SR_RULES,
  VT_RULES,
  type Rule,
} from "./rules/index.ts";

const makeRuleRunner = (rules: readonly Rule[]) => ({
  runAll: (ctx: LintContext) => runRules(rules, ctx),
});

export class RuleRunner extends Context.Service<RuleRunner>()("routine-lint/RuleRunner", {
  make: Effect.succeed(makeRuleRunner(FX_CORE_RULES)),
}) {
  static readonly layerFXCore = Layer.effect(RuleRunner, RuleRunner.make);

  static get layerFX(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(FX_RULES));
  }

  static get layerPH(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(PH_RULES));
  }

  static get layerSR(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(SR_RULES));
  }

  static get layerPB(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(PB_RULES));
  }

  static get layerHB(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(HB_RULES));
  }

  static get layerVT(): Layer.Layer<RuleRunner> {
    return Layer.succeed(RuleRunner, makeRuleRunner(VT_RULES));
  }
}

export type { Rule };
