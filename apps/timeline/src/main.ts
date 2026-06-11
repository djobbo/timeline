import { Command, Runtime, Subscription, Ui } from "foldkit";
import { afterCommit } from "foldkit/render";
import { Array, Effect, Match as M, Option, Schema as S, pipe } from "effect";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";
import { html, type Html } from "foldkit/html";
import { v4 as uuidv4 } from "uuid";

const DRAG_HOLD_MS = 100;
const DRAG_CLIP_WIDTH_REM = 4;
const DRAG_CLIP_WIDTH = `${DRAG_CLIP_WIDTH_REM}rem`;
const LEFT_MOUSE_BUTTON = 0;
const TIMELINE_CLIPS_CONTAINER_ID = "timeline-clips";
const DROP_PLACEHOLDER_ID = "drop-placeholder";

const PendingClipPress = S.Struct({
  itemId: S.String,
  containerId: S.String,
  index: S.Number,
  screenX: S.Number,
  screenY: S.Number,
  clientX: S.Number,
  clientY: S.Number,
});

const DragGhostAnchor = S.Struct({
  clientX: S.Number,
  clientY: S.Number,
  offsetRatioX: S.Number,
  offsetRatioY: S.Number,
});

const dragClipSizePx = (): { width: number; height: number } => {
  const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return {
    width: rootFontSize * DRAG_CLIP_WIDTH_REM,
    height: rootFontSize * DRAG_CLIP_WIDTH_REM,
  };
};

const isDragModeActive = (dragAndDrop: Ui.DragAndDrop.Model): boolean =>
  dragAndDrop.dragState._tag !== "Idle";

const clipWidth = (model: Model, clip: Clip): string =>
  isDragModeActive(model.clipsDragAndDrop) ? DRAG_CLIP_WIDTH : `${clip.duration * model.zoom}px`;

const findDraggedClip = (model: Model, draggedId: string): Option.Option<Clip> =>
  pipe(
    model.clips,
    Array.findFirst(({ id }) => id === draggedId),
  );

const dragSourceIndex = (dragAndDrop: Ui.DragAndDrop.Model): number =>
  M.value(dragAndDrop.dragState).pipe(
    M.tag("Pending", (pending) => pending.index),
    M.tag("Dragging", (dragging) => dragging.sourceIndex),
    M.tag("KeyboardDragging", (keyboardDragging) => keyboardDragging.sourceIndex),
    M.orElse(() => 0),
  );

const Clip = S.Struct({
  id: S.String,
  duration: S.Number,
  selected: S.optionalKey(S.Boolean),
  hovered: S.optionalKey(S.Boolean),
});
export type Clip = typeof Clip.Type;

export const Model = S.Struct({
  time: S.Number,
  zoom: S.Number,
  clips: S.Array(Clip),
  clipsDragAndDrop: Ui.DragAndDrop.Model,
  dragHoldVersion: S.Number,
  maybePendingClipPress: S.Option(PendingClipPress),
  maybeDragGhostAnchor: S.Option(DragGhostAnchor),
  timelinePanX: S.Number,
  suppressClickForClipId: S.Option(S.String),
});
export type Model = typeof Model.Type;

const SetTime = m("SetTime", { time: S.Number });
const AddClip = m("AddClip", { id: S.String, duration: S.Number });
const RemoveClip = m("RemoveClip", { id: S.String });
const SelectClip = m("SelectClip", { id: S.String });
const DeselectAllClips = m("DeselectAllClips");
const PressedClip = m("PressedClip", {
  itemId: S.String,
  containerId: S.String,
  index: S.Number,
  screenX: S.Number,
  screenY: S.Number,
  clientX: S.Number,
  clientY: S.Number,
});
const ReleasedClip = m("ReleasedClip");
const ElapsedDragHold = m("ElapsedDragHold", {
  version: S.Number,
  clientX: S.Number,
  clientY: S.Number,
  offsetRatioX: S.Number,
  offsetRatioY: S.Number,
});
const DragAndDropClip = m("DragAndDropClip", {
  message: Ui.DragAndDrop.Message,
});
const TimelinePanAdjusted = m("TimelinePanAdjusted", { panX: S.Number });
const Message = S.Union([
  SetTime,
  AddClip,
  RemoveClip,
  SelectClip,
  DeselectAllClips,
  PressedClip,
  ReleasedClip,
  ElapsedDragHold,
  DragAndDropClip,
  TimelinePanAdjusted,
]);
export type Message = typeof Message.Type;

const ActivateDragAfterHold = Command.define(
  "ActivateDragAfterHold",
  {
    version: S.Number,
    itemId: S.String,
    clientX: S.Number,
    clientY: S.Number,
  },
  ElapsedDragHold,
)(({ version, itemId, clientX, clientY }) =>
  Effect.gen(function* () {
    yield* Effect.sleep(DRAG_HOLD_MS);
    const { offsetRatioX, offsetRatioY } = yield* Effect.sync(() => {
      const element = document.querySelector(`[data-draggable-id="${itemId}"]`);
      if (!(element instanceof HTMLElement)) {
        return { offsetRatioX: 0, offsetRatioY: 0 };
      }
      const rect = element.getBoundingClientRect();
      return {
        offsetRatioX: rect.width > 0 ? (clientX - rect.left) / rect.width : 0,
        offsetRatioY: rect.height > 0 ? (clientY - rect.top) / rect.height : 0,
      };
    });
    return ElapsedDragHold({ version, clientX, clientY, offsetRatioX, offsetRatioY });
  }),
);

const AdjustTimelinePan = Command.define(
  "AdjustTimelinePan",
  {
    clientX: S.Number,
    offsetRatioX: S.Number,
    currentPanX: S.Number,
  },
  TimelinePanAdjusted,
)(({ clientX, offsetRatioX, currentPanX }) =>
  Effect.gen(function* () {
    yield* afterCommit;
    return yield* Effect.sync(() => {
      const placeholder = document.querySelector(
        `[data-drop-placeholder-id="${DROP_PLACEHOLDER_ID}"]`,
      );
      if (!(placeholder instanceof HTMLElement)) {
        return TimelinePanAdjusted({ panX: currentPanX });
      }
      const { width } = dragClipSizePx();
      const grabPointViewportX = placeholder.getBoundingClientRect().left + offsetRatioX * width;
      return TimelinePanAdjusted({ panX: currentPanX + (clientX - grabPointViewportX) });
    });
  }),
);

const adjustTimelinePanCommand = (
  clientX: number,
  offsetRatioX: number,
  currentPanX: number,
): Command.Command<Message> => AdjustTimelinePan({ clientX, offsetRatioX, currentPanX });

export const update = (
  model: Model,
  message: Message,
): readonly [Model, ReadonlyArray<Command.Command<Message>>] =>
  M.value(message).pipe(
    M.withReturnType<readonly [Model, ReadonlyArray<Command.Command<Message>>]>(),
    M.tagsExhaustive({
      SetTime: ({ time }) => [evo(model, { time: () => time }), []],
      AddClip: ({ id, duration }) => [
        evo(model, {
          clips: (clips) => [...clips, { id, duration, selected: false, hovered: false }],
        }),
        [],
      ],
      RemoveClip: ({ id }) => [
        evo(model, { clips: (clips) => clips.filter((clip) => clip.id !== id) }),
        [],
      ],
      SelectClip: ({ id }) => {
        if (Option.exists(model.suppressClickForClipId, (suppressedId) => suppressedId === id)) {
          return [evo(model, { suppressClickForClipId: () => Option.none() }), []];
        }

        return [
          evo(model, {
            clips: (clips) =>
              clips.map((clip) => {
                if (clip.id === id) {
                  return { ...clip, selected: true };
                }
                if (clip.selected) {
                  return { ...clip, selected: false };
                }
                return clip;
              }),
          }),
          [],
        ];
      },
      DeselectAllClips: () => {
        if (Option.isSome(model.suppressClickForClipId)) {
          return [evo(model, { suppressClickForClipId: () => Option.none() }), []];
        }

        return [
          evo(model, {
            clips: (clips) =>
              clips.map((clip) => (clip.selected ? { ...clip, selected: false } : clip)),
          }),
          [],
        ];
      },
      PressedClip: (press) => {
        if (isDragModeActive(model.clipsDragAndDrop)) {
          return [model, []];
        }

        const version = model.dragHoldVersion + 1;
        return [
          evo(model, {
            dragHoldVersion: () => version,
            maybePendingClipPress: () => Option.some(press),
          }),
          [
            ActivateDragAfterHold({
              version,
              itemId: press.itemId,
              clientX: press.clientX,
              clientY: press.clientY,
            }),
          ],
        ];
      },
      ReleasedClip: () => {
        if (Option.isNone(model.maybePendingClipPress)) {
          return [model, []];
        }

        return [
          evo(model, {
            dragHoldVersion: (version) => version + 1,
            maybePendingClipPress: () => Option.none(),
          }),
          [],
        ];
      },
      ElapsedDragHold: ({ version, clientX, clientY, offsetRatioX, offsetRatioY }) => {
        if (version !== model.dragHoldVersion) {
          return [model, []];
        }

        return Option.match(model.maybePendingClipPress, {
          onNone: () => [model, []],
          onSome: (press) => {
            const [nextModel, dragCommands] = update(
              evo(model, {
                maybePendingClipPress: () => Option.none(),
                maybeDragGhostAnchor: () =>
                  Option.some({ clientX, clientY, offsetRatioX, offsetRatioY }),
                suppressClickForClipId: () => Option.some(press.itemId),
              }),
              DragAndDropClip({
                message: Ui.DragAndDrop.PressedDraggable({
                  itemId: press.itemId,
                  containerId: press.containerId,
                  index: press.index,
                  screenX: press.screenX,
                  screenY: press.screenY,
                }),
              }),
            );

            return [
              nextModel,
              [
                ...dragCommands,
                adjustTimelinePanCommand(clientX, offsetRatioX, nextModel.timelinePanX),
              ],
            ];
          },
        });
      },
      TimelinePanAdjusted: ({ panX }) => [evo(model, { timelinePanX: () => panX }), []],
      DragAndDropClip: ({ message: dragMessage }) => {
        const [nextDragAndDrop, dragCommands, maybeOutMessage] = Ui.DragAndDrop.update(
          model.clipsDragAndDrop,
          dragMessage,
        );

        const mappedCommands = Command.mapMessages(dragCommands, (message) =>
          DragAndDropClip({ message }),
        );

        const clearDragSession = (nextModel: Model) =>
          evo(nextModel, {
            suppressClickForClipId: () => Option.none(),
            maybeDragGhostAnchor: () => Option.none(),
            timelinePanX: () => 0,
          });

        return Option.match(maybeOutMessage, {
          onNone: () => [evo(model, { clipsDragAndDrop: () => nextDragAndDrop }), mappedCommands],
          onSome: (outMessage) =>
            M.value(outMessage).pipe(
              M.withReturnType<readonly [Model, ReadonlyArray<Command.Command<Message>>]>(),
              M.tagsExhaustive({
                Reordered: ({ itemId, fromIndex, toIndex }) => [
                  clearDragSession(
                    evo(model, {
                      clips: (clips) => {
                        const clip = clips.find((clip) => clip.id === itemId);
                        if (!clip) {
                          return clips;
                        }
                        const newClips = [...clips];
                        newClips.splice(fromIndex, 1);
                        newClips.splice(toIndex, 0, clip);
                        return newClips;
                      },
                      clipsDragAndDrop: () => nextDragAndDrop,
                    }),
                  ),
                  mappedCommands,
                ],
                Cancelled: () => [
                  clearDragSession(evo(model, { clipsDragAndDrop: () => nextDragAndDrop })),
                  mappedCommands,
                ],
              }),
            ),
        });
      },
    }),
  );

const clipsragAndDropSubscriptions = Subscription.lift({
  dragPointer: Ui.DragAndDrop.subscriptions.documentPointer,
  dragEscape: Ui.DragAndDrop.subscriptions.documentEscape,
  dragKeyboard: Ui.DragAndDrop.subscriptions.documentKeyboard,
  autoScroll: Ui.DragAndDrop.subscriptions.autoScroll,
})<Model, Message>({
  toChildModel: (model) => model.clipsDragAndDrop,
  toParentMessage: (message) => DragAndDropClip({ message }),
});

const subscriptions = Subscription.aggregate<Model, Message>()(clipsragAndDropSubscriptions);

const init: Runtime.ProgramInit<Model, Message> = () => [
  {
    time: 0,
    zoom: 1,
    clips: [
      {
        id: "1",
        duration: 250,
      },
      {
        id: "2",
        duration: 200,
      },
    ],
    clipsDragAndDrop: Ui.DragAndDrop.init({
      id: "clips-drag-and-drop",
      orientation: "Horizontal",
    }),
    dragHoldVersion: 0,
    maybePendingClipPress: Option.none(),
    maybeDragGhostAnchor: Option.none(),
    timelinePanX: 0,
    suppressClickForClipId: Option.none(),
  },
  [],
];

const ghostPositionStyle = (
  clientX: number,
  clientY: number,
  offsetRatioX: number,
  offsetRatioY: number,
): Record<string, string> => {
  const { width, height } = dragClipSizePx();
  return {
    position: "fixed",
    top: "0",
    left: "0",
    transform: `translate3d(${clientX - offsetRatioX * width}px, ${clientY - offsetRatioY * height}px, 0)`,
    "pointer-events": "none",
    "z-index": "9999",
  };
};

export const ghostStyle = (model: Model): Option.Option<Record<string, string>> => {
  const { dragState } = model.clipsDragAndDrop;

  if (dragState._tag === "Dragging") {
    return Option.map(model.maybeDragGhostAnchor, ({ offsetRatioX, offsetRatioY }) =>
      ghostPositionStyle(
        dragState.current.clientX,
        dragState.current.clientY,
        offsetRatioX,
        offsetRatioY,
      ),
    );
  }

  if (dragState._tag === "Pending") {
    return Option.map(
      model.maybeDragGhostAnchor,
      ({ clientX, clientY, offsetRatioX, offsetRatioY }) =>
        ghostPositionStyle(clientX, clientY, offsetRatioX, offsetRatioY),
    );
  }

  return Option.none();
};

const GhostClip = (model: Model): Html => {
  const h = html<Message>();
  if (!isDragModeActive(model.clipsDragAndDrop)) {
    return null;
  }

  const ghostContent = pipe(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    Option.flatMap((draggedId) => findDraggedClip(model, draggedId)),
    Option.match({
      onNone: () => ["Ghost Clip"] as const,
      onSome: (clip) => [`#${clip.id}`] as const,
    }),
  );

  const ghostWidth = isDragModeActive(model.clipsDragAndDrop) ? DRAG_CLIP_WIDTH : "4rem";

  return h.div(
    [
      h.Class("rounded-md p-2 min-w-16 h-16 overflow-hidden bg-gray-700 shadow-lg"),
      h.Style({
        ...Option.match(ghostStyle(model), {
          onSome: (style) => style,
          onNone: () => ({}),
        }),
        width: ghostWidth,
      }),
      h.AriaHidden(true),
    ],
    [...ghostContent],
  );
};

const TimelineClip = (model: Model, index: number, clip: Clip): Html => {
  const h = html<Message>();

  const isHolding = Option.exists(model.maybePendingClipPress, (press) => press.itemId === clip.id);

  const baseClasses =
    "rounded-md p-2 min-w-16 h-16 overflow-hidden cursor-grab active:cursor-grabbing";
  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "bg-blue-500"),
    M.orElse(() => "bg-gray-700"),
  );
  const holdClasses = isHolding ? " ring-2 ring-blue-400 scale-[0.98]" : "";

  return h.button(
    [
      h.DataAttribute("draggable-id", clip.id),
      h.DataAttribute("sortable-id", clip.id),
      h.Role("option"),
      h.AriaRoleDescription("draggable"),
      h.Tabindex(0),
      h.OnPointerDown((_pointerType, button, screenX, screenY, _timeStamp, clientX, clientY) =>
        button === LEFT_MOUSE_BUTTON
          ? Option.some(
              PressedClip({
                itemId: clip.id,
                containerId: TIMELINE_CLIPS_CONTAINER_ID,
                index,
                screenX,
                screenY,
                clientX,
                clientY,
              }),
            )
          : Option.none(),
      ),
      h.OnPointerUp(() =>
        Option.isSome(model.maybePendingClipPress) ? Option.some(ReleasedClip()) : Option.none(),
      ),
      h.OnKeyDownPreventDefault((key) =>
        key === " " || key === "Enter"
          ? model.clipsDragAndDrop.dragState._tag === "Idle"
            ? Option.some(
                DragAndDropClip({
                  message: Ui.DragAndDrop.ActivatedKeyboardDrag({
                    itemId: clip.id,
                    containerId: TIMELINE_CLIPS_CONTAINER_ID,
                    index,
                  }),
                }),
              )
            : Option.none()
          : Option.none(),
      ),
      h.Style({
        "touch-action": "none",
        "user-select": "none",
        "-webkit-user-select": "none",
        width: clipWidth(model, clip),
      }),
      h.Class(`${baseClasses} ${selectedClasses}${holdClasses}`),
      h.OnClick(clip.selected ? DeselectAllClips() : SelectClip({ id: clip.id })),
    ],
    [
      `#${clip.id}`,
      M.value(clip.selected).pipe(
        M.when(true, () => "Selected"),
        M.orElse(() => ""),
      ),
    ],
  );
};

export const timelineClipsStyle = (model: Model): Record<string, string> => ({
  justifyContent: "flex-start",
  ...(isDragModeActive(model.clipsDragAndDrop)
    ? { transform: `translateX(${model.timelinePanX}px)` }
    : {}),
});

const dropPlaceholder = (): Html => {
  const h = html<Message>();

  return h.li(
    [
      h.DataAttribute("drop-placeholder-id", DROP_PLACEHOLDER_ID),
      h.Class("rounded-md border-2 border-dashed border-blue-400/50 h-16 shrink-0"),
      h.Style({ width: DRAG_CLIP_WIDTH }),
      h.AriaHidden(true),
    ],
    [],
  );
};

const previewClipElements = (model: Model): ReadonlyArray<Html> => {
  const defaultClips = model.clips.map((clip, index) => TimelineClip(model, index, clip));

  if (!isDragModeActive(model.clipsDragAndDrop)) {
    return defaultClips;
  }

  return Option.match(Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop), {
    onNone: () => defaultClips,
    onSome: (draggedId) => {
      const visibleClips = model.clips.filter(({ id }) => id !== draggedId);
      const clipElements = visibleClips.map((clip) => {
        const originalIndex = model.clips.findIndex(({ id }) => id === clip.id);
        return TimelineClip(model, originalIndex, clip);
      });

      const maybeTarget = Ui.DragAndDrop.maybeDropTarget(model.clipsDragAndDrop);
      const targetIndex = Option.match(maybeTarget, {
        onNone: () => Math.min(dragSourceIndex(model.clipsDragAndDrop), visibleClips.length),
        onSome: ({ index }) => Math.min(index, visibleClips.length),
      });

      const insertElement = dropPlaceholder();

      return pipe(
        clipElements,
        Array.insertAt(targetIndex, insertElement),
        Option.getOrElse(() => [...clipElements, insertElement]),
      );
    },
  });
};

const TimelineClips = (model: Model): Html => {
  const h = html<Message>();

  return h.div(
    [h.Class("relative")],
    [
      h.ul(
        [
          ...Ui.DragAndDrop.droppable<Message>(TIMELINE_CLIPS_CONTAINER_ID, "TimelineClips"),
          h.Class("flex gap-1 h-16 px-4"),
          h.Style(timelineClipsStyle(model)),
        ],
        previewClipElements(model),
      ),
      GhostClip(model),
    ],
  );
};

const Timeline = (model: Model): Html => {
  const h = html<Message>();
  return h.div([h.Class("w-full overflow-x-auto bg-gray-800 min-h-16")], [TimelineClips(model)]);
};

const view = (model: Model) => {
  const h = html<Message>();

  return {
    title: `Timeline: ${model.time} (${model.clips.length} clips)`,
    body: h.div(
      [h.Class("timeline")],
      [
        h.header(
          [h.Class("timeline-header")],
          [
            h.h1([h.Class("timeline-title")], ["Timeline"]),
            h.button(
              [h.Class("timeline-add-clip"), h.OnClick(AddClip({ id: uuidv4(), duration: 150 }))],
              ["Add Clip"],
            ),
          ],
        ),
        h.div([h.Class("timeline-time")], [model.time.toString()]),
        Timeline(model),
      ],
    ),
  };
};

const program = Runtime.makeProgram({
  Model,
  init,
  update,
  view,
  container: document.getElementById("root"),
  devTools: {
    Message,
  },
  subscriptions,
});

Runtime.run(program);
