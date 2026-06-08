import { Duration, Effect, Layer, Match as M, Option, Schema as S, String } from "effect";
import { Command } from "foldkit";
import type { Document, Html } from "foldkit/html";
import { html } from "foldkit/html";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";
import {
  Apparatus,
  CompetitionLevel,
  Diagnostic,
  LintReport,
  apparatusOptions,
} from "routine-core";
import type { RoutineCodec } from "routine-core";
import { type RoutineLinter, layerWithCodecForApparatus, lintStringFx } from "routine-lint";

// CONSTANT

const LINT_DEBOUNCE = Duration.millis(300);
const DEFAULT_ROUTINE_SOURCE = "I.19, (NW→SW II.1+III.3), I.61";

const SYNTAX_HINTS: Record<Apparatus, string> = {
  FX: "Elements: I.1, connections: II.1+III.3, floor segments: (NW→SW I.5), (→NE II.3)",
  PH: "Elements: I.1, connections: II.1+II.3, no floor segments",
  SR: "Elements: I.1, connections: II.1+III.1",
  PB: "Elements: I.1, connections: III.1+III.2",
  HB: "Elements: I.1, connections: II.1+II.3",
  VT: "Vault IDs: 5.2 or 5.2, 6.0 for two-vault mode",
};

const VaultCount = S.Literals([1, 2] as const);
type VaultCount = typeof VaultCount.Type;

// MODEL

export const Model = S.Struct({
  apparatus: Apparatus,
  level: CompetitionLevel,
  vaultCount: VaultCount,
  routineSource: S.String,
  lintGeneration: S.Number,
  maybeReport: S.Option(LintReport),
  maybeLintError: S.Option(S.String),
});
export type Model = typeof Model.Type;

// MESSAGE

export const UpdatedRoutineSource = m("UpdatedRoutineSource", { source: S.String });
export const SelectedApparatus = m("SelectedApparatus", { apparatus: Apparatus });
export const SelectedLevel = m("SelectedLevel", { level: CompetitionLevel });
export const SelectedVaultCount = m("SelectedVaultCount", { vaultCount: VaultCount });
export const SucceededLint = m("SucceededLint", {
  generation: S.Number,
  report: LintReport,
});
export const FailedLint = m("FailedLint", { generation: S.Number, error: S.String });

export const Message = S.Union([
  UpdatedRoutineSource,
  SelectedApparatus,
  SelectedLevel,
  SelectedVaultCount,
  SucceededLint,
  FailedLint,
]);
export type Message = typeof Message.Type;

// INIT

export const init = (): readonly [Model, ReadonlyArray<Command.Command<Message>>] => {
  const model: Model = {
    apparatus: "FX",
    level: "senior",
    vaultCount: 1,
    routineSource: DEFAULT_ROUTINE_SOURCE,
    lintGeneration: 1,
    maybeReport: Option.none(),
    maybeLintError: Option.none(),
  };

  return [model, [lintRequest(model, 1)]];
};

// COMMAND

export const LintRoutine = Command.define(
  "LintRoutine",
  {
    generation: S.Number,
    source: S.String,
    apparatus: Apparatus,
    level: CompetitionLevel,
    vaultCount: VaultCount,
  },
  SucceededLint,
  FailedLint,
)(({ generation, source, apparatus, level, vaultCount }) =>
  Effect.gen(function* () {
    yield* Effect.sleep(LINT_DEBOUNCE);
    const options =
      apparatus === "VT"
        ? apparatusOptions(apparatus, level, vaultCount)
        : apparatusOptions(apparatus, level);
    const layer = layerWithCodecForApparatus(apparatus) as Layer.Layer<
      RoutineLinter | RoutineCodec
    >;
    const report = yield* lintStringFx(source, options).pipe(Effect.provide(layer));
    return SucceededLint({ generation, report });
  }).pipe(
    Effect.catch((error: unknown) =>
      Effect.succeed(
        FailedLint({
          generation,
          error: error instanceof Error ? error.message : "Lint failed",
        }),
      ),
    ),
  ),
);

// UPDATE

type UpdateReturn = readonly [Model, ReadonlyArray<Command.Command<Message>>];
const withUpdateReturn = M.withReturnType<UpdateReturn>();

const lintRequest = (model: Model, generation: number) =>
  LintRoutine({
    generation,
    source: String.trim(model.routineSource),
    apparatus: model.apparatus,
    level: model.level,
    vaultCount: model.vaultCount,
  });

const scheduleLint = (model: Model): UpdateReturn => {
  const generation = model.lintGeneration + 1;

  if (String.isEmpty(String.trim(model.routineSource))) {
    return [
      evo(model, {
        lintGeneration: () => generation,
        maybeReport: () => Option.none(),
        maybeLintError: () => Option.none(),
      }),
      [],
    ];
  }

  const nextModel = evo(model, {
    lintGeneration: () => generation,
    maybeLintError: () => Option.none(),
  });

  return [nextModel, [lintRequest(nextModel, generation)]];
};

export const update = (model: Model, message: Message): UpdateReturn =>
  M.value(message).pipe(
    withUpdateReturn,
    M.tagsExhaustive({
      UpdatedRoutineSource: ({ source }) =>
        scheduleLint(evo(model, { routineSource: () => source })),

      SelectedApparatus: ({ apparatus }) =>
        scheduleLint(evo(model, { apparatus: () => apparatus })),

      SelectedLevel: ({ level }) => scheduleLint(evo(model, { level: () => level })),

      SelectedVaultCount: ({ vaultCount }) =>
        scheduleLint(evo(model, { vaultCount: () => vaultCount })),

      SucceededLint: ({ generation, report }) =>
        generation === model.lintGeneration
          ? [
              evo(model, {
                maybeReport: () => Option.some(report),
                maybeLintError: () => Option.none(),
              }),
              [],
            ]
          : [model, []],

      FailedLint: ({ generation, error }) =>
        generation === model.lintGeneration
          ? [
              evo(model, {
                maybeReport: () => Option.none(),
                maybeLintError: () => Option.some(error),
              }),
              [],
            ]
          : [model, []],
    }),
  );

// VIEW

const routinePlaceholder = (apparatus: Apparatus): string =>
  apparatus === "VT" ? "5.2" : "I.19, (NW→SW II.1+III.3), I.61";

const scoreBreakdownRows = (apparatus: Apparatus, report: LintReport): ReadonlyArray<Html> => {
  const h = html<Message>();
  const entries =
    apparatus === "VT"
      ? [{ label: "Vault value", value: report.score.total.toFixed(1) }]
      : [
          { label: "Element values", value: report.score.elementValueTotal.toFixed(1) },
          {
            label: "Group requirements",
            value: report.score.groupRequirements.total.toFixed(1),
          },
          {
            label: "Connection bonus",
            value: report.score.connectionBonus.total.toFixed(1),
          },
        ];

  return entries.flatMap(({ label, value }) => [h.dt([], [label]), h.dd([], [value])]);
};

const scorePanelChildren = (model: Model): ReadonlyArray<Html> => {
  const h = html<Message>();

  return Option.match(model.maybeReport, {
    onNone: () => [
      h.dl([h.Id("score-breakdown")], []),
      h.p([h.Id("score-total"), h.Class("total")], []),
    ],
    onSome: (report) => [
      h.dl([h.Id("score-breakdown")], scoreBreakdownRows(model.apparatus, report)),
      h.p([h.Id("score-total"), h.Class("total")], [`Total: ${report.score.total.toFixed(1)}`]),
    ],
  });
};

const diagnosticItemView = (diagnostic: Diagnostic): Html => {
  const h = html<Message>();

  return h.li(
    [h.Class(diagnostic.severity)],
    [h.span([h.Class("code")], [diagnostic.code]), ` ${diagnostic.message}`],
  );
};

const diagnosticsPanelView = (model: Model): Html => {
  const h = html<Message>();

  return Option.match(model.maybeLintError, {
    onSome: (error) => h.ul([h.Id("diagnostics-list")], [h.li([h.Class("error")], [error])]),
    onNone: () =>
      Option.match(model.maybeReport, {
        onNone: () => h.ul([h.Id("diagnostics-list")], []),
        onSome: (report) =>
          h.ul(
            [h.Id("diagnostics-list")],
            report.diagnostics.map((diagnostic) => diagnosticItemView(diagnostic)),
          ),
      }),
  });
};

const apparatusOptionsView = (model: Model): ReadonlyArray<Html> => {
  const h = html<Message>();
  const apparatuses: ReadonlyArray<{ value: Apparatus; label: string }> = [
    { value: "FX", label: "Floor (FX)" },
    { value: "PH", label: "Pommel Horse (PH)" },
    { value: "SR", label: "Still Rings (SR)" },
    { value: "PB", label: "Parallel Bars (PB)" },
    { value: "HB", label: "Horizontal Bar (HB)" },
    { value: "VT", label: "Vault (VT)" },
  ];

  return apparatuses.map(({ value, label }) =>
    h.option([h.Value(value), ...(model.apparatus === value ? [h.Selected(true)] : [])], [label]),
  );
};

const levelOptionsView = (model: Model): ReadonlyArray<Html> => {
  const h = html<Message>();
  const levels: ReadonlyArray<{ value: CompetitionLevel; label: string }> = [
    { value: "senior", label: "Senior" },
    { value: "junior", label: "Junior" },
    { value: "youth", label: "Youth" },
    { value: "child", label: "Child" },
  ];

  return levels.map(({ value, label }) =>
    h.option([h.Value(value), ...(model.level === value ? [h.Selected(true)] : [])], [label]),
  );
};

const vaultCountOptionsView = (model: Model): ReadonlyArray<Html> => {
  const h = html<Message>();
  const counts: ReadonlyArray<VaultCount> = [1, 2];

  return counts.map((count) =>
    h.option(
      [h.Value(count.toString()), ...(model.vaultCount === count ? [h.Selected(true)] : [])],
      [count.toString()],
    ),
  );
};

export const view = (model: Model): Document => {
  const h = html<Message>();

  const body = h.div(
    [h.Id("app")],
    [
      h.header(
        [],
        [
          h.h1([], ["MAG Routine Editor"]),
          h.div(
            [h.Class("controls")],
            [
              h.label(
                [],
                [
                  "Apparatus",
                  h.select(
                    [
                      h.Id("apparatus"),
                      h.OnChange((value) => SelectedApparatus({ apparatus: value as Apparatus })),
                    ],
                    apparatusOptionsView(model),
                  ),
                ],
              ),
              h.label(
                [],
                [
                  "Level",
                  h.select(
                    [
                      h.Id("level"),
                      h.OnChange((value) => SelectedLevel({ level: value as CompetitionLevel })),
                    ],
                    levelOptionsView(model),
                  ),
                ],
              ),
              h.label(
                [h.Id("vault-count-label"), h.Hidden(model.apparatus !== "VT")],
                [
                  "Vault count",
                  h.select(
                    [
                      h.Id("vault-count"),
                      h.OnChange((value) =>
                        SelectedVaultCount({ vaultCount: Number(value) as VaultCount }),
                      ),
                    ],
                    vaultCountOptionsView(model),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
      h.main(
        [],
        [
          h.section(
            [h.Class("editor-panel")],
            [
              h.textarea(
                [
                  h.Id("routine-input"),
                  h.Spellcheck(false),
                  h.Placeholder(routinePlaceholder(model.apparatus)),
                  h.Value(model.routineSource),
                  h.OnInput((source) => UpdatedRoutineSource({ source })),
                ],
                [],
              ),
              h.p([h.Id("syntax-hint"), h.Class("hint")], [SYNTAX_HINTS[model.apparatus]]),
            ],
          ),
          h.aside(
            [h.Class("results-panel")],
            [
              h.section(
                [h.Id("score-panel")],
                [h.h2([], ["D-Score"]), ...scorePanelChildren(model)],
              ),
              h.section(
                [h.Id("diagnostics-panel")],
                [h.h2([], ["Diagnostics"]), diagnosticsPanelView(model)],
              ),
            ],
          ),
        ],
      ),
    ],
  );

  return { title: "MAG Routine Editor", body };
};
