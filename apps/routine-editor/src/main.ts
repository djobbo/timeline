import { Duration, Effect, Layer, Match as M, Option, Schema as S, String } from "effect";
import { Command } from "foldkit";
import type { Document } from "foldkit/html";
import { html } from "foldkit/html";
import { evo } from "foldkit/struct";
import {
  Apparatus,
  CompetitionLevel,
  apparatusOptions,
  encodeRoutine,
  insertNode,
  makeConnectionNode,
  makeElementNode,
  makeElementRef,
  makeLineSegmentNode,
  mergeNodesIntoConnection,
  moveNode,
  parseCopIdInput,
  parseTokensPermissive,
  parseVaultIdInput,
  removeNodeAt,
  replaceNodeAt,
  splitConnectionAt,
  connectionWithRef,
  tokenize,
  type Routine,
  type RoutineNode,
} from "routine-core";
import { layerWithCodecForApparatus, lintStringFx } from "routine-lint";
import type { RoutineCodec } from "routine-core";
import type { RoutineLinter } from "routine-lint";
import {
  blockIdsForNodeCount,
  blockIndexForId,
  insertBlockId,
  moveBlockId,
  removeBlockId,
} from "./blockRegistry.ts";
import { loadCatalog } from "./catalog.ts";
export { Message, Model } from "./messages.ts";

import {
  FailedLint,
  Message,
  Model,
  SelectedApparatus,
  SelectedLevel,
  SelectedVaultCount,
  SucceededLint,
} from "./messages.ts";
import { elementPickerView } from "./view/elementPicker.ts";
import { inspectorView } from "./view/inspector.ts";
import { resultsPanelView } from "./view/results.ts";
import { sourcePanelView } from "./view/sourcePanel.ts";
import { timelineView } from "./view/timeline.ts";

const LINT_DEBOUNCE = Duration.millis(300);

const DEFAULT_ROUTINE_SOURCES: Record<Apparatus, string> = {
  FX: "I.19, (NW→SW II.1+III.3), I.61",
  PH: "I.1, II.1+II.3",
  SR: "I.1, II.1+III.1",
  PB: "I.1, III.1+III.2",
  HB: "I.1, II.1+II.3",
  VT: "5.2",
};

const parseDefaultRoutine = (apparatus: Apparatus): Routine => {
  const source = DEFAULT_ROUTINE_SOURCES[apparatus];
  return parseTokensPermissive(tokenize(source)).routine;
};

const encodeModelSource = (routine: Routine): string => encodeRoutine(routine);

const withRoutine = (
  model: Model,
  routine: Routine,
  blockIds: readonly string[],
  options?: { clearSelection?: boolean },
): Model =>
  evo(model, {
    routine: () => routine,
    blockIds: () => [...blockIds],
    routineSource: () => encodeModelSource(routine),
    sourceParseError: () => Option.none(),
    ...(options?.clearSelection ? { selectedBlockId: () => Option.none() } : {}),
  });

const parseRefInput = (apparatus: Apparatus, input: string) =>
  apparatus === "VT" ? parseVaultIdInput(input) : parseCopIdInput(input);

const defaultPlaceholderRef = (apparatus: Apparatus) => {
  if (apparatus === "VT") return parseVaultIdInput("5.2")!;
  return makeElementRef("I", "1");
};

// INIT

export const init = (): readonly [Model, ReadonlyArray<Command.Command<Message>>] => {
  const apparatus: Apparatus = "FX";
  const level: CompetitionLevel = "senior";
  const routine = parseDefaultRoutine(apparatus);
  const model: Model = {
    apparatus,
    level,
    vaultCount: 1,
    routine,
    blockIds: blockIdsForNodeCount(routine.nodes.length),
    routineSource: encodeModelSource(routine),
    selectedBlockId: Option.none(),
    pickerOpen: false,
    pickerInsertIndex: 0,
    pickerSearch: "",
    pickerGroup: Option.none(),
    sourceExpanded: false,
    sourceParseError: Option.none(),
    catalog: loadCatalog(apparatus, level),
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
    vaultCount: Model.fields.vaultCount,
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

const scheduleLint = (model: Model, options?: { clearSelection?: boolean }): UpdateReturn => {
  const generation = model.lintGeneration + 1;
  const nextModel = evo(model, {
    lintGeneration: () => generation,
    maybeLintError: () => Option.none(),
    ...(options?.clearSelection ? { selectedBlockId: () => Option.none() } : {}),
  });

  if (model.routine.nodes.length === 0) {
    return [
      evo(nextModel, {
        maybeReport: () => Option.none(),
      }),
      [],
    ];
  }

  return [nextModel, [lintRequest(nextModel, generation)]];
};

const applyRoutineChange = (
  model: Model,
  routine: Routine,
  blockIds: readonly string[],
  options?: { clearSelection?: boolean },
): UpdateReturn => scheduleLint(withRoutine(model, routine, blockIds, options));

const updateNodeRef = (model: Model, index: number, node: RoutineNode): UpdateReturn =>
  applyRoutineChange(model, replaceNodeAt(model.routine, index, node), model.blockIds);

const apparatusChange = (model: Model, apparatus: Apparatus): UpdateReturn => {
  const routine = parseDefaultRoutine(apparatus);
  const level = model.level;
  return scheduleLint(
    evo(model, {
      apparatus: () => apparatus,
      routine: () => routine,
      blockIds: () => blockIdsForNodeCount(routine.nodes.length),
      routineSource: () => encodeModelSource(routine),
      catalog: () => loadCatalog(apparatus, level),
      selectedBlockId: () => Option.none(),
      sourceParseError: () => Option.none(),
      pickerOpen: () => false,
    }),
    { clearSelection: true },
  );
};

export const update = (model: Model, message: Message): UpdateReturn =>
  M.value(message).pipe(
    withUpdateReturn,
    M.tagsExhaustive({
      SelectedApparatus: ({ apparatus }) => apparatusChange(model, apparatus),

      SelectedLevel: ({ level }) =>
        scheduleLint(
          evo(model, {
            level: () => level,
            catalog: () => loadCatalog(model.apparatus, level),
          }),
        ),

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

      SelectedBlock: ({ clientId }) => [
        evo(model, {
          selectedBlockId: () => (clientId === null ? Option.none() : Option.some(clientId)),
        }),
        [],
      ],

      OpenedPicker: ({ insertIndex }) => [
        evo(model, {
          pickerOpen: () => true,
          pickerInsertIndex: () => insertIndex,
          pickerSearch: () => "",
          pickerGroup: () => Option.none(),
        }),
        [],
      ],

      ClosedPicker: () => [
        evo(model, {
          pickerOpen: () => false,
        }),
        [],
      ],

      PickerSearchChanged: ({ search }) => [evo(model, { pickerSearch: () => search }), []],

      PickerGroupChanged: ({ group }) => [
        evo(model, {
          pickerGroup: () => (group === null ? Option.none() : Option.some(group)),
        }),
        [],
      ],

      PickedElement: ({ ref, insertIndex }) =>
        applyRoutineChange(
          evo(model, { pickerOpen: () => false }),
          insertNode(model.routine, insertIndex, makeElementNode(ref)),
          insertBlockId(model.blockIds, insertIndex),
        ),

      RequestedAppendElement: () => [
        evo(model, {
          pickerOpen: () => true,
          pickerInsertIndex: () => model.routine.nodes.length,
          pickerSearch: () => "",
          pickerGroup: () => Option.none(),
        }),
        [],
      ],

      RequestedAppendConnection: () => {
        const index = model.routine.nodes.length;
        const refs =
          model.apparatus === "VT"
            ? [defaultPlaceholderRef("VT")]
            : [makeElementRef("II", "1"), makeElementRef("III", "1")];
        return applyRoutineChange(
          model,
          insertNode(model.routine, index, makeConnectionNode(refs)),
          insertBlockId(model.blockIds, index),
        );
      },

      RequestedAppendLineSegment: () => {
        const index = model.routine.nodes.length;
        return applyRoutineChange(
          model,
          insertNode(
            model.routine,
            index,
            makeLineSegmentNode("SW", [makeElementRef("II", "1")], "NW"),
          ),
          insertBlockId(model.blockIds, index),
        );
      },

      RemovedBlock: ({ clientId }) => {
        const index = blockIndexForId(model.blockIds, clientId);
        if (index === undefined) return [model, []];
        return applyRoutineChange(
          model,
          removeNodeAt(model.routine, index),
          removeBlockId(model.blockIds, index),
          { clearSelection: true },
        );
      },

      MovedBlockLeft: ({ clientId }) => {
        const fromIndex = blockIndexForId(model.blockIds, clientId);
        if (fromIndex === undefined || fromIndex === 0) return [model, []];
        return applyRoutineChange(
          model,
          moveNode(model.routine, fromIndex, fromIndex - 1),
          moveBlockId(model.blockIds, fromIndex, fromIndex - 1),
        );
      },

      MovedBlockRight: ({ clientId }) => {
        const fromIndex = blockIndexForId(model.blockIds, clientId);
        if (fromIndex === undefined || fromIndex >= model.routine.nodes.length - 1)
          return [model, []];
        return applyRoutineChange(
          model,
          moveNode(model.routine, fromIndex, fromIndex + 1),
          moveBlockId(model.blockIds, fromIndex, fromIndex + 1),
        );
      },

      MovedBlockToIndex: ({ clientId, toIndex }) => {
        const fromIndex = blockIndexForId(model.blockIds, clientId);
        if (fromIndex === undefined || fromIndex === toIndex) return [model, []];
        return applyRoutineChange(
          model,
          moveNode(model.routine, fromIndex, toIndex),
          moveBlockId(model.blockIds, fromIndex, toIndex),
        );
      },

      UpdatedElementRef: ({ clientId, copIdInput, connectionElementIndex, segmentInnerIndex }) => {
        const index = blockIndexForId(model.blockIds, clientId);
        if (index === undefined) return [model, []];
        const ref = parseRefInput(model.apparatus, copIdInput);
        if (!ref) return [model, []];

        const node = model.routine.nodes[index];
        if (!node) return [model, []];

        if (node._tag === "Element" && connectionElementIndex === undefined) {
          return updateNodeRef(model, index, makeElementNode(ref));
        }

        if (node._tag === "Connection" && connectionElementIndex !== undefined) {
          return updateNodeRef(model, index, connectionWithRef(node, connectionElementIndex, ref));
        }

        if (node._tag === "LineSegment" && segmentInnerIndex !== undefined) {
          const inner = node.elements[segmentInnerIndex];
          if (!inner || inner._tag !== "Element") return [model, []];
          const elements = node.elements.map((child, i) =>
            i === segmentInnerIndex ? makeElementNode(ref) : child,
          );
          return updateNodeRef(model, index, { ...node, elements });
        }

        return [model, []];
      },

      UpdatedLineSegmentCorners: ({ clientId, from, to }) => {
        const index = blockIndexForId(model.blockIds, clientId);
        if (index === undefined) return [model, []];
        const node = model.routine.nodes[index];
        if (!node || node._tag !== "LineSegment") return [model, []];
        return updateNodeRef(model, index, {
          ...node,
          to,
          ...(from !== undefined
            ? { from, fromImplicit: undefined }
            : { from: undefined, fromImplicit: true as const }),
        });
      },

      MergedBlockWithNext: ({ clientId }) => {
        const index = blockIndexForId(model.blockIds, clientId);
        if (index === undefined || index >= model.routine.nodes.length - 1) return [model, []];
        const left = model.routine.nodes[index]!;
        const right = model.routine.nodes[index + 1]!;
        const merged = mergeNodesIntoConnection(left, right);
        if (!merged) return [model, []];

        const routine = replaceNodeAt(removeNodeAt(model.routine, index + 1), index, merged);
        const blockIds = removeBlockId(model.blockIds, index + 1);
        return applyRoutineChange(model, routine, blockIds);
      },

      SplitConnectionBlock: ({ clientId, afterIndex }) => {
        const index = blockIndexForId(model.blockIds, clientId);
        if (index === undefined) return [model, []];
        const node = model.routine.nodes[index];
        if (!node || node._tag !== "Connection") return [model, []];
        const [left, right] = splitConnectionAt(node, afterIndex);
        const routine = insertNode(replaceNodeAt(model.routine, index, left), index + 1, right);
        const blockIds = insertBlockId(model.blockIds, index + 1);
        return applyRoutineChange(model, routine, blockIds);
      },

      ToggledSourcePanel: () => [evo(model, { sourceExpanded: () => !model.sourceExpanded }), []],

      UpdatedRoutineSource: ({ source }) => {
        if (source === model.routineSource) return [model, []];

        const trimmed = String.trim(source);
        if (String.isEmpty(trimmed)) {
          return applyRoutineChange(
            evo(model, {
              routineSource: () => source,
              sourceParseError: () => Option.none(),
            }),
            { _tag: "Sequence", nodes: [] },
            [],
            { clearSelection: true },
          );
        }

        const parsed = parseTokensPermissive(tokenize(trimmed));
        if (parsed.diagnostics.length > 0) {
          return [
            evo(model, {
              routineSource: () => source,
              sourceParseError: () =>
                Option.some(parsed.diagnostics.map((d) => d.message).join("; ")),
            }),
            [],
          ];
        }

        const blockIds = blockIdsForNodeCount(parsed.routine.nodes.length);
        return applyRoutineChange(
          evo(model, { routineSource: () => source }),
          parsed.routine,
          blockIds,
          { clearSelection: true },
        );
      },
    }),
  );

// VIEW

const apparatusOptionsView = (model: Model) => {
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

const levelOptionsView = (model: Model) => {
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

const vaultCountOptionsView = (model: Model) => {
  const h = html<Message>();
  const counts = [1, 2] as const;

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
                        SelectedVaultCount({ vaultCount: Number(value) as 1 | 2 }),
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
            [timelineView(model), inspectorView(model), sourcePanelView(model)],
          ),
          resultsPanelView(model),
        ],
      ),
      elementPickerView(model),
    ],
  );

  return { title: "MAG Routine Editor", body };
};
