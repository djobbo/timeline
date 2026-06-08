import { Context, Effect, Layer } from "effect";
import type {
  CountedElement,
  CountingResult,
  Diagnostic,
  LintOptions,
  ResolvedRoutine,
} from "routine-core";
import { diagnostic, makeCountingResult, VALUE_POINTS } from "routine-core";

const STRENGTH_EXEMPT = new Set(["I.19", "I.31"]);

export const selectionPriority = (element: CountedElement["element"]): number => {
  if (element.ref.number === "?") return Infinity;
  if (element.tags.includes("balance")) return -1;
  return VALUE_POINTS[element.value];
};

const toCounted = (element: CountedElement["element"], inCounting8: boolean): CountedElement => ({
  element,
  index: element.index,
  difficultyPoints: element.ref.number === "?" ? 0 : inCounting8 ? VALUE_POINTS[element.value] : 0,
  inCounting8,
});

export const greedySelect = (resolved: ResolvedRoutine): CountingResult => {
  const candidates = [...resolved.elements];
  const sorted = candidates
    .map((element) => ({ element, priority: selectionPriority(element) }))
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.element.index - b.element.index;
    });

  const countingSet = new Set(sorted.slice(0, 8).map((c) => c.element.index));
  const counting = candidates
    .filter((el) => countingSet.has(el.index))
    .map((el) => toCounted(el, true));
  const nonCounting = candidates
    .filter((el) => !countingSet.has(el.index))
    .map((el) => toCounted(el, false));

  const diagnostics: Diagnostic[] = [];
  for (const item of nonCounting) {
    diagnostics.push(
      diagnostic(
        "NON_COUNTING_ELEMENT",
        "info",
        `${item.element.ref.copId} excluded from counting 8`,
        item.element.span,
      ),
    );
  }
  for (const item of counting) {
    if (item.element.ref.number === "?") {
      diagnostics.push(
        diagnostic(
          "NG_ELEMENT",
          "warning",
          `Unlisted element ${item.element.ref.copId} in counting 8`,
          item.element.span,
        ),
      );
    }
  }

  return makeCountingResult(counting, nonCounting, diagnostics);
};

export const vaultSelect = (resolved: ResolvedRoutine, options: LintOptions): CountingResult => {
  const maxVaults = options.vaultCount ?? 1;
  const counting = resolved.elements.slice(0, maxVaults).map((el) => toCounted(el, true));
  const nonCounting = resolved.elements.slice(maxVaults).map((el) => toCounted(el, false));
  return makeCountingResult(counting, nonCounting, []);
};

export class CountingSelector extends Context.Service<CountingSelector>()(
  "routine-lint/CountingSelector",
  {
    make: Effect.succeed({
      select: (resolved: ResolvedRoutine, _options: LintOptions) =>
        Effect.sync(() => greedySelect(resolved)),
    }),
  },
) {
  static readonly layerGreedy = Layer.effect(this, this.make);

  static get layerPH(): Layer.Layer<CountingSelector> {
    return Layer.succeed(CountingSelector, {
      select: (resolved, _options) => Effect.sync(() => greedySelect(resolved)),
    });
  }

  static get layerSR(): Layer.Layer<CountingSelector> {
    return CountingSelector.layerPH;
  }

  static get layerPB(): Layer.Layer<CountingSelector> {
    return CountingSelector.layerPH;
  }

  static get layerHB(): Layer.Layer<CountingSelector> {
    return CountingSelector.layerPH;
  }

  static get layerVT(): Layer.Layer<CountingSelector> {
    return Layer.succeed(CountingSelector, {
      select: (resolved, options) => Effect.sync(() => vaultSelect(resolved, options)),
    });
  }
}

export { STRENGTH_EXEMPT };
