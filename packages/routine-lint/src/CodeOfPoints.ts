import { Context, Effect, Layer, Option } from "effect";
import {
  apparatusData,
  buildLookup,
  buildVaultLookup,
  fx2025,
  STUB_ELEMENTS,
  vt2025,
} from "cop-data";
import type {
  Apparatus,
  CopElement,
  CvForbiddenPair,
  Diagnostic,
  ElementRef,
  LintOptions,
  ResolvedElement,
  ResolvedRoutine,
  Routine,
} from "routine-core";
import { diagnostic, flattenElements, makeResolvedRoutine, validateCopId } from "routine-core";

const lookupOption = <A>(value: A | undefined) => Option.fromNullishOr(value);

const resolveNgElement = (
  ref: ElementRef,
  index: number,
  span?: ResolvedElement["span"],
): ResolvedElement => ({
  ref,
  name: "Unlisted element",
  value: "A",
  elementGroup: ref.group,
  tags: [],
  restrictions: [],
  index,
  ...(span !== undefined ? { span } : {}),
});

const resolveElement = (
  ref: ElementRef,
  index: number,
  lookup: Map<string, CopElement>,
  options: LintOptions,
  span?: ResolvedElement["span"],
): { element: ResolvedElement; diagnostics: Diagnostic[] } => {
  const diagnostics: Diagnostic[] = [];
  const copIdError = validateCopId(ref);
  if (copIdError) {
    diagnostics.push({ ...copIdError, ...(span !== undefined ? { span } : {}) });
  }

  if (ref.number === "?") {
    diagnostics.push(diagnostic("NG_ELEMENT", "warning", `Unlisted element ${ref.copId}`, span));
    return { element: resolveNgElement(ref, index, span), diagnostics };
  }

  const cop = lookup.get(ref.copId);
  if (!cop) {
    diagnostics.push(
      diagnostic("UNRECOGNIZED_ELEMENT", "error", `Unknown element ${ref.copId}`, span),
    );
    return {
      element: {
        ref,
        name: "Unknown",
        value: "A",
        elementGroup: ref.group,
        tags: [],
        restrictions: [],
        index,
        ...(span !== undefined ? { span } : {}),
      },
      diagnostics,
    };
  }

  for (const restriction of cop.restrictions) {
    if (restriction.levels.includes(options.level)) {
      diagnostics.push(
        diagnostic("ELEMENT_RESTRICTED", "warning", `${ref.copId}: ${restriction.reason}`, span),
      );
    }
  }

  return {
    element: {
      ref,
      name: cop.name,
      value: cop.value,
      elementGroup: cop.elementGroup,
      tags: [...cop.tags],
      restrictions: [...cop.restrictions],
      index,
      ...(span !== undefined ? { span } : {}),
    },
    diagnostics,
  };
};

const resolveElementRoutine = (
  routine: Routine,
  lookup: Map<string, CopElement>,
  options: LintOptions,
): ResolvedRoutine => {
  const flat = flattenElements(routine);
  const elements: ResolvedElement[] = [];
  const diagnostics: Diagnostic[] = [];

  for (const [index, node] of flat.entries()) {
    const result = resolveElement(node.ref, index, lookup, options, node.span);
    elements.push(result.element);
    diagnostics.push(...result.diagnostics);
  }

  return makeResolvedRoutine(routine, elements, diagnostics);
};

export class CodeOfPoints extends Context.Service<CodeOfPoints>()("routine-lint/CodeOfPoints", {
  make: Effect.sync(() => {
    const lookup = buildLookup(fx2025);
    return {
      resolveRoutine: (routine: Routine, options: LintOptions) =>
        Effect.sync(() => resolveElementRoutine(routine, lookup, options)),
      lookup: (copId: string) => Effect.sync(() => lookupOption(lookup.get(copId))),
      cvForbiddenPairs: () => fx2025.cvForbiddenPairs ?? [],
    };
  }),
}) {
  static readonly layerFX2025 = Layer.effect(this, this.make);

  private static layerFromData(data: {
    lookup: Map<string, CopElement>;
    forbidden: readonly CvForbiddenPair[];
  }): Layer.Layer<CodeOfPoints> {
    return Layer.succeed(this, {
      resolveRoutine: (routine, options) =>
        Effect.sync(() => resolveElementRoutine(routine, data.lookup, options)),
      lookup: (copId: string) => Effect.sync(() => lookupOption(data.lookup.get(copId))),
      cvForbiddenPairs: () => data.forbidden,
    });
  }

  static layerForApparatus(apparatus: Apparatus): Layer.Layer<CodeOfPoints> {
    const data = apparatusData[apparatus];
    if (!data) {
      throw new Error(`No cop-data for apparatus: ${apparatus}`);
    }
    const lookup = buildLookup(data);
    return this.layerFromData({ lookup, forbidden: data.cvForbiddenPairs ?? [] });
  }

  static get layerStub(): Layer.Layer<CodeOfPoints> {
    return this.layerFromData({
      lookup: new Map(STUB_ELEMENTS.map((el) => [el.copId, el])),
      forbidden: [],
    });
  }

  static get layerPH2025(): Layer.Layer<CodeOfPoints> {
    return CodeOfPoints.layerForApparatus("PH");
  }

  static get layerSR2025(): Layer.Layer<CodeOfPoints> {
    return CodeOfPoints.layerForApparatus("SR");
  }

  static get layerPB2025(): Layer.Layer<CodeOfPoints> {
    return CodeOfPoints.layerForApparatus("PB");
  }

  static get layerHB2025(): Layer.Layer<CodeOfPoints> {
    return CodeOfPoints.layerForApparatus("HB");
  }
}

export class VaultCodeOfPoints extends Context.Service<VaultCodeOfPoints>()(
  "routine-lint/VaultCodeOfPoints",
  {
    make: Effect.sync(() => {
      const lookup = buildVaultLookup(vt2025);
      return {
        resolveRoutine: (routine: Routine, options: LintOptions) =>
          Effect.sync(() => {
            const flat = flattenElements(routine);
            const elements: ResolvedElement[] = [];
            const diagnostics: Diagnostic[] = [];

            for (const [index, node] of flat.entries()) {
              const vaultId = node.ref.copId;
              const vault = lookup.get(vaultId);
              if (!vault) {
                diagnostics.push(
                  diagnostic(
                    "UNRECOGNIZED_ELEMENT",
                    "error",
                    `Unknown vault ${vaultId}`,
                    node.span,
                  ),
                );
                elements.push({
                  ref: node.ref,
                  name: "Unknown vault",
                  value: "A",
                  elementGroup: "VT",
                  tags: [],
                  restrictions: [],
                  index,
                  ...(node.span !== undefined ? { span: node.span } : {}),
                });
                continue;
              }
              for (const restriction of vault.restrictions) {
                if (restriction.levels.includes(options.level)) {
                  diagnostics.push(
                    diagnostic(
                      "ELEMENT_RESTRICTED",
                      "warning",
                      `${vaultId}: ${restriction.reason}`,
                      node.span,
                    ),
                  );
                }
              }
              elements.push({
                ref: node.ref,
                name: vault.name,
                value: "A",
                elementGroup: "VT",
                tags: ["vault"],
                restrictions: [...vault.restrictions],
                index,
                vaultValue: vault.value,
                ...(node.span !== undefined ? { span: node.span } : {}),
              } as ResolvedElement & { vaultValue: number });
            }
            return makeResolvedRoutine(routine, elements, diagnostics);
          }),
        lookupVault: (vaultId: string) => Effect.sync(() => lookupOption(lookup.get(vaultId))),
      };
    }),
  },
) {}

export const VaultCodeOfPointsLayerVT2025 = Layer.effect(VaultCodeOfPoints, VaultCodeOfPoints.make);

export type { ResolvedElement };
