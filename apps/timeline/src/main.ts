import { Command, Runtime, Subscription, Ui } from "foldkit";
import { afterPaint } from "foldkit/render";
import { Array, Effect, Match as M, Option, Schema as S, pipe } from "effect";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";
import { html, type Html } from "foldkit/html";
import { v4 as uuidv4 } from "uuid";

const DRAG_HOLD_MS = 100;
const DRAG_CLIP_WIDTH_REM = 3.5;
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

const GHOST_GRAB_RATIO_X = 0.5;

const DragGhostAnchor = S.Struct({
  anchorTop: S.Number,
  anchorClientX: S.Number,
});

const TIMELINE_CLIP_GAP_PX = 4;
const TIMELINE_CLIP_PADDING_X_PX = 16;

const dragClipLayoutX = (index: number): number => {
  const { width } = dragClipSizePx();
  return TIMELINE_CLIP_PADDING_X_PX + index * (width + TIMELINE_CLIP_GAP_PX);
};

const dragTrackContentWidth = (itemCount: number): number => {
  if (itemCount === 0) {
    return TIMELINE_CLIP_PADDING_X_PX * 2;
  }
  const { width } = dragClipSizePx();
  return (
    TIMELINE_CLIP_PADDING_X_PX * 2 + itemCount * width + (itemCount - 1) * TIMELINE_CLIP_GAP_PX
  );
};

const normalClipLayoutX = (clips: readonly Clip[], index: number, zoom: number): number => {
  let x = TIMELINE_CLIP_PADDING_X_PX;
  for (let i = 0; i < index; i++) {
    x += clips[i]!.duration * zoom + TIMELINE_CLIP_GAP_PX;
  }
  return x;
};

const normalTrackContentWidth = (clips: readonly Clip[], zoom: number): number => {
  if (clips.length === 0) {
    return TIMELINE_CLIP_PADDING_X_PX * 2;
  }
  const clipsWidth = clips.reduce((sum, clip) => sum + clip.duration * zoom, 0);
  return TIMELINE_CLIP_PADDING_X_PX * 2 + clipsWidth + (clips.length - 1) * TIMELINE_CLIP_GAP_PX;
};

const clipLayoutStyle = (layoutX: number): Record<string, string> => ({
  transform: `translateX(${layoutX}px)`,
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

const timelineLayerClass = (active: boolean, layer: "normal" | "drag"): string => {
  const stateClass = active ? "timeline-layer-active" : "timeline-layer-inactive";
  const overflowClass =
    active && layer === "normal" ? "overflow-x-auto overflow-y-hidden" : "overflow-hidden";
  return `timeline-layer ${stateClass} absolute inset-0 ${overflowClass}`;
};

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

type DragPreviewContext = { draggedId: string; sourceIndex: number };

const maybeDragPreviewContext = (model: Model): Option.Option<DragPreviewContext> =>
  pipe(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    Option.map((draggedId) => ({
      draggedId,
      sourceIndex: dragSourceIndex(model.clipsDragAndDrop),
    })),
    Option.orElse(() =>
      pipe(
        model.maybePendingClipPress,
        Option.map((press) => ({
          draggedId: press.itemId,
          sourceIndex: press.index,
        })),
      ),
    ),
  );

const syncScrollToDragLayer = (): void => {
  const normalLayer = document.querySelector('[data-timeline-layer="normal"]');
  const dragLayer = document.querySelector('[data-timeline-layer="drag"]');
  if (normalLayer instanceof HTMLElement && dragLayer instanceof HTMLElement) {
    dragLayer.scrollLeft = normalLayer.scrollLeft;
  }
};

const readTimelinePanX = (): number => {
  const track = document.querySelector('[data-timeline-layer="drag"] .timeline-clips-track');
  if (!(track instanceof HTMLElement)) {
    return 0;
  }
  const transform = getComputedStyle(track).transform;
  if (transform === "none") {
    return 0;
  }
  return new DOMMatrix(transform).m41;
};

const findDropPlaceholder = (): HTMLElement | null => {
  const element = document
    .querySelector('[data-timeline-layer="drag"]')
    ?.querySelector(`[data-drop-placeholder-id="${DROP_PLACEHOLDER_ID}"]`);
  return element instanceof HTMLElement ? element : null;
};

const measureGhostAnchorTop = (itemId: string): number => {
  const element = document
    .querySelector('[data-timeline-layer="normal"]')
    ?.querySelector(`[data-draggable-id="${itemId}"]`);
  return element instanceof HTMLElement ? element.getBoundingClientRect().top : 0;
};

const measureTimelinePanX = (clientX: number): number => {
  syncScrollToDragLayer();
  const placeholder = findDropPlaceholder();
  if (!placeholder) {
    return readTimelinePanX();
  }
  const { width } = dragClipSizePx();
  const grabPointViewportX = placeholder.getBoundingClientRect().left + GHOST_GRAB_RATIO_X * width;
  return readTimelinePanX() + (clientX - grabPointViewportX);
};

const PreviewImage = S.Struct({
  url: S.String,
});

const clipPreviewUrl = (id: string): string =>
  `https://picsum.photos/seed/${encodeURIComponent(id)}/128/128`;

const Clip = S.Struct({
  id: S.String,
  duration: S.Number,
  selected: S.optionalKey(S.Boolean),
  hovered: S.optionalKey(S.Boolean),
  previewImage: PreviewImage,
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
  panX: S.Number,
  ghostAnchorTop: S.Number,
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
  },
  ElapsedDragHold,
)(({ version, itemId, clientX }) =>
  Effect.gen(function* () {
    yield* Effect.sleep(DRAG_HOLD_MS);
    yield* afterPaint;
    const ghostAnchorTop = yield* Effect.sync(() => measureGhostAnchorTop(itemId));
    const panX = yield* Effect.sync(() => measureTimelinePanX(clientX));
    return ElapsedDragHold({ version, clientX, panX, ghostAnchorTop });
  }),
);

const PrecomputeTimelinePan = Command.define(
  "PrecomputeTimelinePan",
  {
    clientX: S.Number,
  },
  TimelinePanAdjusted,
)(({ clientX }) =>
  Effect.gen(function* () {
    yield* afterPaint;
    return yield* Effect.sync(() => TimelinePanAdjusted({ panX: measureTimelinePanX(clientX) }));
  }),
);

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
          clips: (clips) => [
            ...clips,
            {
              id,
              duration,
              selected: false,
              hovered: false,
              previewImage: { url: clipPreviewUrl(id) },
            },
          ],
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
            }),
            PrecomputeTimelinePan({
              clientX: press.clientX,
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
            timelinePanX: () => 0,
          }),
          [],
        ];
      },
      ElapsedDragHold: ({ version, clientX, panX, ghostAnchorTop }) => {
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
                  Option.some({ anchorTop: ghostAnchorTop, anchorClientX: clientX }),
                timelinePanX: () => panX,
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

            return [nextModel, dragCommands];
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
        previewImage: { url: clipPreviewUrl("1") },
      },
      {
        id: "2",
        duration: 200,
        previewImage: { url: clipPreviewUrl("2") },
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

const ghostPositionStyle = (clientX: number, anchorTop: number): Record<string, string> => {
  const { width } = dragClipSizePx();
  return {
    position: "fixed",
    top: "0",
    left: "0",
    transform: `translate3d(${clientX - width / 2}px, ${anchorTop}px, 0)`,
    "pointer-events": "none",
    "z-index": "9999",
  };
};

export const ghostStyle = (model: Model): Option.Option<Record<string, string>> => {
  const { dragState } = model.clipsDragAndDrop;

  if (dragState._tag === "Dragging") {
    return Option.map(model.maybeDragGhostAnchor, ({ anchorTop }) =>
      ghostPositionStyle(dragState.current.clientX, anchorTop),
    );
  }

  if (dragState._tag === "Pending") {
    return Option.map(model.maybeDragGhostAnchor, ({ anchorTop, anchorClientX }) =>
      ghostPositionStyle(anchorClientX, anchorTop),
    );
  }

  return Option.none();
};

const ClipPreviewImage = (clip: Clip): Html => {
  const h = html<Message>();

  return h.img([
    h.Class("timeline-clip-preview"),
    h.Src(clip.previewImage.url),
    h.Alt(`Clip ${clip.id}`),
    h.Draggable(false),
  ]);
};

const GhostClip = (model: Model): Html => {
  const h = html<Message>();

  const ghostPreview = pipe(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    Option.flatMap((draggedId) => findDraggedClip(model, draggedId)),
    Option.match({
      onNone: () => ["Ghost Clip"] as const,
      onSome: (clip) => [ClipPreviewImage(clip)] as const,
    }),
  );

  return h.div(
    [
      h.Class("relative rounded-md h-16 overflow-hidden bg-gray-700 shadow-lg shrink-0"),
      h.Style({
        ...Option.match(ghostStyle(model), {
          onSome: (style) => style,
          onNone: () => ({}),
        }),
        width: DRAG_CLIP_WIDTH,
      }),
      h.AriaHidden(true),
    ],
    [...ghostPreview],
  );
};

const NormalTimelineClip = (model: Model, index: number, clip: Clip, layoutX: number): Html => {
  const h = html<Message>();

  const isHolding = Option.exists(model.maybePendingClipPress, (press) => press.itemId === clip.id);

  const baseClasses =
    "relative rounded-md min-w-16 h-16 overflow-hidden cursor-grab active:cursor-grabbing shrink-0";
  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "ring-2 ring-blue-400 ring-inset"),
    M.orElse(() => ""),
  );
  const holdClasses = isHolding ? " ring-2 ring-blue-400 scale-[0.98]" : "";

  return h.keyed("li")(
    clip.id,
    [h.Class("timeline-clip-layout"), h.Style(clipLayoutStyle(layoutX))],
    [
      h.button(
        [
          h.DataAttribute("draggable-id", clip.id),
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
            Option.isSome(model.maybePendingClipPress)
              ? Option.some(ReleasedClip())
              : Option.none(),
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
            width: `${clip.duration * model.zoom}px`,
          }),
          h.Class(`${baseClasses} ${selectedClasses}${holdClasses}`),
          h.OnClick(clip.selected ? DeselectAllClips() : SelectClip({ id: clip.id })),
        ],
        [ClipPreviewImage(clip)],
      ),
    ],
  );
};

const DragTimelineClip = (model: Model, clip: Clip, layoutX: number): Html => {
  const h = html<Message>();

  const shakeClasses = Option.exists(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    (draggedId) => draggedId !== clip.id,
  )
    ? " timeline-clip-shake"
    : "";

  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "ring-2 ring-blue-400 ring-inset"),
    M.orElse(() => ""),
  );

  return h.keyed("li")(
    clip.id,
    [h.Class("timeline-clip-layout"), h.Style(clipLayoutStyle(layoutX))],
    [
      h.button(
        [
          h.DataAttribute("draggable-id", clip.id),
          h.DataAttribute("sortable-id", clip.id),
          h.Role("option"),
          h.AriaRoleDescription("draggable"),
          h.Tabindex(-1),
          h.Style({
            width: DRAG_CLIP_WIDTH,
            "touch-action": "none",
            "user-select": "none",
            "-webkit-user-select": "none",
          }),
          h.Class(
            `relative rounded-md h-16 overflow-hidden shrink-0 ${selectedClasses}${shakeClasses}`,
          ),
        ],
        [ClipPreviewImage(clip)],
      ),
    ],
  );
};

export const dragTimelineTrackStyle = (
  model: Model,
  itemCount: number,
): Record<string, string> => ({
  transform: `translateX(${model.timelinePanX}px)`,
  minWidth: `${dragTrackContentWidth(itemCount)}px`,
});

const dropPlaceholder = (layoutX: number): Html => {
  const h = html<Message>();

  return h.keyed("li")(
    DROP_PLACEHOLDER_ID,
    [
      h.DataAttribute("drop-placeholder-id", DROP_PLACEHOLDER_ID),
      h.Class(
        "timeline-clip-layout rounded-md border-2 border-dashed border-blue-400/50 h-16 shrink-0",
      ),
      h.Style({ ...clipLayoutStyle(layoutX), width: DRAG_CLIP_WIDTH }),
      h.AriaHidden(true),
    ],
    [],
  );
};

const dragTrackLayoutIndexes = (
  visibleClips: readonly Clip[],
  targetIndex: number,
): ReadonlyMap<string, number> => {
  type DragTrackItem = { id: string };

  const visualItems: ReadonlyArray<DragTrackItem> = pipe(
    visibleClips.map((clip) => ({ id: clip.id })),
    Array.insertAt(targetIndex, { id: DROP_PLACEHOLDER_ID }),
    Option.getOrElse(() => [
      ...visibleClips.map((clip) => ({ id: clip.id })),
      { id: DROP_PLACEHOLDER_ID },
    ]),
  );

  return new Map(visualItems.map((item, index) => [item.id, index] as const));
};

const dragTimelineClipElements = (model: Model): ReadonlyArray<Html> =>
  Option.match(maybeDragPreviewContext(model), {
    onNone: () => [],
    onSome: ({ draggedId, sourceIndex }) => {
      const visibleClips = model.clips.filter(({ id }) => id !== draggedId);

      const maybeTarget = Ui.DragAndDrop.maybeDropTarget(model.clipsDragAndDrop);
      const targetIndex = Option.match(maybeTarget, {
        onNone: () => Math.min(sourceIndex, visibleClips.length),
        onSome: ({ index }) => Math.min(index, visibleClips.length),
      });

      const layoutIndexById = dragTrackLayoutIndexes(visibleClips, targetIndex);

      return [
        ...visibleClips.map((clip) =>
          DragTimelineClip(model, clip, dragClipLayoutX(layoutIndexById.get(clip.id) ?? 0)),
        ),
        dropPlaceholder(
          dragClipLayoutX(layoutIndexById.get(DROP_PLACEHOLDER_ID) ?? visibleClips.length),
        ),
      ];
    },
  });

const NormalTimeline = (model: Model): Html => {
  const h = html<Message>();
  const layoutIndexById = new Map(model.clips.map((clip, index) => [clip.id, index] as const));

  return h.ul(
    [
      h.Class("timeline-clips-track relative h-16 px-4"),
      h.Style({ minWidth: `${normalTrackContentWidth(model.clips, model.zoom)}px` }),
    ],
    [...model.clips]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((clip) => {
        const index = layoutIndexById.get(clip.id) ?? 0;
        return NormalTimelineClip(
          model,
          index,
          clip,
          normalClipLayoutX(model.clips, index, model.zoom),
        );
      }),
  );
};

const DragTimeline = (model: Model): Html => {
  const h = html<Message>();
  const clipElements = dragTimelineClipElements(model);

  return h.div(
    [h.Class("relative")],
    [
      h.ul(
        [
          ...Ui.DragAndDrop.droppable<Message>(TIMELINE_CLIPS_CONTAINER_ID, "TimelineClips"),
          h.Class("timeline-clips-track relative h-16 px-4"),
          h.Style(dragTimelineTrackStyle(model, clipElements.length)),
        ],
        clipElements,
      ),
      GhostClip(model),
    ],
  );
};

const Timeline = (model: Model): Html => {
  const h = html<Message>();
  const dragActive = isDragModeActive(model.clipsDragAndDrop);

  return h.div(
    [h.Class("w-full overflow-hidden bg-gray-800 min-h-16")],
    [
      h.div(
        [h.Class("relative min-h-16 overflow-hidden")],
        [
          h.div(
            [
              h.Class(timelineLayerClass(!dragActive, "normal")),
              h.DataAttribute("timeline-layer", "normal"),
            ],
            [NormalTimeline(model)],
          ),
          h.div(
            [
              h.Class(timelineLayerClass(dragActive, "drag")),
              h.DataAttribute("timeline-layer", "drag"),
            ],
            [DragTimeline(model)],
          ),
        ],
      ),
    ],
  );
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
