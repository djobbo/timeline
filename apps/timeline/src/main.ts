import { Command, Runtime, Subscription, Ui } from "foldkit";
import { afterPaint } from "foldkit/render";
import { Array, Effect, Match as M, Option, Schedule, Schema as S, Stream, pipe } from "effect";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";
import { html, type Html } from "foldkit/html";
import { v4 as uuidv4 } from "uuid";

const DRAG_HOLD_MS = 100;
const DRAG_MOVEMENT_THRESHOLD_PX = 5;
const PAN_INERTIA_FRICTION = 0.92;
const PAN_INERTIA_MIN_VELOCITY = 0.02;
const PAN_INERTIA_FRAME_MS = 16;
const PAN_VELOCITY_SAMPLE_MAX_MS = 50;
const TIMELINE_CLIP_SHAKE_PHASE_STEP_MS = 45;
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

const TimelinePanSession = S.Struct({
  anchorClientX: S.Number,
  anchorScrollLeft: S.Number,
  didMove: S.Boolean,
  lastClientX: S.Number,
  lastTimestamp: S.Number,
  velocityPxPerMs: S.Number,
});
type TimelinePanSession = typeof TimelinePanSession.Type;

const initialTimelinePanSession = (
  clientX: number,
  scrollLeft: number,
  timestamp: number,
  didMove = false,
): TimelinePanSession => ({
  anchorClientX: clientX,
  anchorScrollLeft: scrollLeft,
  didMove,
  lastClientX: clientX,
  lastTimestamp: timestamp,
  velocityPxPerMs: 0,
});

const updateTimelinePanSessionPointer = (
  session: TimelinePanSession,
  clientX: number,
  timestamp: number,
): TimelinePanSession => {
  const elapsedMs = Math.min(
    Math.max(timestamp - session.lastTimestamp, 1),
    PAN_VELOCITY_SAMPLE_MAX_MS,
  );

  return {
    ...session,
    lastClientX: clientX,
    lastTimestamp: timestamp,
    velocityPxPerMs: (clientX - session.lastClientX) / elapsedMs,
  };
};

const TIMELINE_CLIP_GAP_PX = 4;
const TIMELINE_CLIP_PADDING_X_PX = 16;
const TIMELINE_UNITS_PER_SECOND = 100;
const MIN_CLIP_DURATION = 40;

const ClipResizeEdge = S.Literals(["Left", "Right"]);

const ClipResizeSession = S.Struct({
  clipId: S.String,
  clipIndex: S.Number,
  edge: ClipResizeEdge,
  anchorStartTime: S.Number,
  anchorEndTime: S.Number,
  anchorClientX: S.Number,
  anchorScrollLeft: S.Number,
});

const packClipsFromZero = (clips: readonly Clip[]): Clip[] => {
  let startTime = 0;
  return clips.map((clip) => {
    const packed = { ...clip, startTime };
    startTime += clip.duration;
    return packed;
  });
};

const normalizeFirstClipStartTime = (
  clips: readonly Clip[],
): { clips: Clip[]; timeShift: number } => {
  if (clips.length === 0) {
    return { clips: [], timeShift: 0 };
  }

  const timeShift = clips[0]!.startTime;
  if (timeShift === 0) {
    return { clips: clips.map((clip) => ({ ...clip })), timeShift: 0 };
  }

  return {
    clips: clips.map((clip) => ({ ...clip, startTime: clip.startTime - timeShift })),
    timeShift,
  };
};

const prefixDuration = (clips: readonly Clip[], index: number): number =>
  clips.slice(0, index).reduce((sum, clip) => sum + clip.duration, 0);

const repackClipsForward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
  const nextClips = clips.map((clip) => ({ ...clip }));
  for (let index = fromIndex + 1; index < nextClips.length; index++) {
    const previousClip = nextClips[index - 1]!;
    nextClips[index] = {
      ...nextClips[index]!,
      startTime: previousClip.startTime + previousClip.duration,
    };
  }
  return nextClips;
};

const repackClipsBackward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
  const nextClips = clips.map((clip) => ({ ...clip }));
  for (let index = fromIndex - 1; index >= 0; index--) {
    const nextClip = nextClips[index + 1]!;
    nextClips[index] = {
      ...nextClips[index]!,
      startTime: nextClip.startTime - nextClips[index]!.duration,
    };
  }
  return nextClips;
};

const resizeClipAtPointer = (
  clips: readonly Clip[],
  session: typeof ClipResizeSession.Type,
  clientX: number,
  zoom: number,
): { clips: readonly Clip[]; timeShift: number } => {
  const deltaTime = (clientX - session.anchorClientX) / zoom;
  const anchorDuration = session.anchorEndTime - session.anchorStartTime;

  if (session.edge === "Right") {
    const duration = Math.max(MIN_CLIP_DURATION, anchorDuration + deltaTime);
    const nextClips = clips.map((clip) =>
      clip.id === session.clipId ? { ...clip, duration } : clip,
    );
    return normalizeFirstClipStartTime(repackClipsForward(nextClips, session.clipIndex));
  }

  const minStartTime = prefixDuration(clips, session.clipIndex);
  const maxStartTime = session.anchorEndTime - MIN_CLIP_DURATION;
  const startTime = Math.min(
    Math.max(session.anchorStartTime + deltaTime, minStartTime),
    maxStartTime,
  );
  const duration = session.anchorEndTime - startTime;

  const nextClips = clips.map((clip) =>
    clip.id === session.clipId ? { ...clip, startTime, duration } : clip,
  );
  return normalizeFirstClipStartTime(
    repackClipsForward(repackClipsBackward(nextClips, session.clipIndex), session.clipIndex),
  );
};

const timeToLayoutX = (timeUnits: number, zoom: number): number =>
  TIMELINE_CLIP_PADDING_X_PX + timeUnits * zoom;

const timelineExtentUnits = (clips: readonly Clip[]): number => {
  if (clips.length === 0) {
    return TIMELINE_UNITS_PER_SECOND * 5;
  }

  return clips.reduce((maxEnd, clip) => Math.max(maxEnd, clip.startTime + clip.duration), 0);
};

const timelineScaleWidth = (clips: readonly Clip[], zoom: number): number =>
  timeToLayoutX(timelineExtentUnits(clips), zoom) + TIMELINE_CLIP_PADDING_X_PX;

const timelineScaleSeconds = (extentUnits: number): readonly number[] => {
  const totalSeconds = Math.ceil(extentUnits / TIMELINE_UNITS_PER_SECOND);
  const seconds: number[] = [];
  for (let second = 0; second <= totalSeconds; second++) {
    seconds.push(second);
  }
  return seconds;
};

const formatTimelineTimeLabel = (seconds: number): string => `${seconds}s`;

const timelinePanPointerDown = (
  button: number,
  clientX: number,
  timestamp: number,
): Option.Option<Message> =>
  button === LEFT_MOUSE_BUTTON
    ? Option.some(StartedTimelinePan({ clientX, timestamp }))
    : Option.none();

const normalClipLayoutX = (clips: readonly Clip[], index: number, zoom: number): number => {
  const clip = clips[index]!;
  return TIMELINE_CLIP_PADDING_X_PX + clip.startTime * zoom + index * TIMELINE_CLIP_GAP_PX;
};

const normalTrackContentWidth = (clips: readonly Clip[], zoom: number): number => {
  if (clips.length === 0) {
    return TIMELINE_CLIP_PADDING_X_PX * 2;
  }
  let maxEnd = TIMELINE_CLIP_PADDING_X_PX;
  for (let index = 0; index < clips.length; index++) {
    const clip = clips[index]!;
    maxEnd = Math.max(maxEnd, normalClipLayoutX(clips, index, zoom) + clip.duration * zoom);
  }
  return maxEnd + TIMELINE_CLIP_PADDING_X_PX;
};

const timelineContentWidth = (clips: readonly Clip[], zoom: number): number =>
  Math.max(normalTrackContentWidth(clips, zoom), timelineScaleWidth(clips, zoom));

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

const timelineLayerClass = (active: boolean): string => {
  const stateClass = active ? "timeline-layer-active" : "timeline-layer-inactive";
  return `timeline-layer ${stateClass} absolute inset-0 overflow-hidden`;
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
  const viewport = document.querySelector(".timeline-viewport");
  const dragLayer = document.querySelector('[data-timeline-layer="drag"]');
  if (viewport instanceof HTMLElement && dragLayer instanceof HTMLElement) {
    dragLayer.scrollLeft = viewport.scrollLeft;
  }
};

const timelineEndLayoutX = (clips: readonly Clip[], zoom: number): number => {
  if (clips.length === 0) {
    return timeToLayoutX(TIMELINE_UNITS_PER_SECOND * 5, zoom);
  }

  const lastIndex = clips.length - 1;
  const lastClip = clips[lastIndex]!;
  return normalClipLayoutX(clips, lastIndex, zoom) + lastClip.duration * zoom;
};

const measureTimelineViewportWidth = (): number => {
  const viewport = document.querySelector(".timeline-viewport");
  if (!(viewport instanceof HTMLElement)) {
    return 0;
  }
  return viewport.clientWidth;
};

const timelineScrollBounds = (
  clips: readonly Clip[],
  zoom: number,
): { minScrollLeft: number; maxScrollLeft: number } => {
  const viewportCenter = measureTimelineViewportWidth() / 2;
  const startX = timeToLayoutX(0, zoom);
  const endX = timelineEndLayoutX(clips, zoom);

  return {
    minScrollLeft: startX - viewportCenter,
    maxScrollLeft: endX - viewportCenter,
  };
};

const clampTimelineScrollLeft = (
  scrollLeft: number,
  clips: readonly Clip[],
  zoom: number,
): number => {
  const { minScrollLeft, maxScrollLeft } = timelineScrollBounds(clips, zoom);
  return Math.min(Math.max(minScrollLeft, scrollLeft), maxScrollLeft);
};

const timelineScrollLeftForStartAtCenter = (clips: readonly Clip[], zoom: number): number => {
  const startX = timeToLayoutX(0, zoom);
  const viewportCenter = measureTimelineViewportWidth() / 2;
  return clampTimelineScrollLeft(startX - viewportCenter, clips, zoom);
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

const measureClipHorizontalEdges = (
  clipId: string,
): Option.Option<{ left: number; right: number }> => {
  const element = document
    .querySelector('[data-timeline-layer="normal"]')
    ?.querySelector(`[data-draggable-id="${clipId}"]`);
  if (!(element instanceof HTMLElement)) {
    return Option.none();
  }
  const rect = element.getBoundingClientRect();
  return Option.some({ left: rect.left, right: rect.right });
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
  `https://picsum.photos/seed/${encodeURIComponent(id)}/1080/1080`;

const Clip = S.Struct({
  id: S.String,
  duration: S.Number,
  startTime: S.Number,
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
  timelineScrollLeft: S.Number,
  maybeTimelinePan: S.Option(TimelinePanSession),
  timelinePanInertiaVelocity: S.Number,
  suppressClickForClipId: S.Option(S.String),
  suppressNextClipClick: S.Boolean,
  maybeClipResize: S.Option(ClipResizeSession),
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
const StartedTimelinePan = m("StartedTimelinePan", { clientX: S.Number, timestamp: S.Number });
const MovedTimelinePan = m("MovedTimelinePan", { clientX: S.Number, timestamp: S.Number });
const EndedTimelinePan = m("EndedTimelinePan");
const TickTimelinePanInertia = m("TickTimelinePanInertia");
const SetTimelineScrollLeft = m("SetTimelineScrollLeft", { scrollLeft: S.Number });
const MovedDuringClipPress = m("MovedDuringClipPress", {
  clientX: S.Number,
  clientY: S.Number,
  timestamp: S.Number,
});
const StartedClipResize = m("StartedClipResize", {
  clipId: S.String,
  edge: ClipResizeEdge,
});
const MovedClipResize = m("MovedClipResize", { clientX: S.Number });
const EndedClipResize = m("EndedClipResize");
const CancelledClipResize = m("CancelledClipResize");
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
  StartedTimelinePan,
  MovedTimelinePan,
  EndedTimelinePan,
  TickTimelinePanInertia,
  SetTimelineScrollLeft,
  MovedDuringClipPress,
  StartedClipResize,
  MovedClipResize,
  EndedClipResize,
  CancelledClipResize,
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

const CenterTimelineAtZero = Command.define(
  "CenterTimelineAtZero",
  {
    clips: S.Array(Clip),
    zoom: S.Number,
  },
  SetTimelineScrollLeft,
)(({ clips, zoom }) =>
  Effect.gen(function* () {
    yield* afterPaint;
    return SetTimelineScrollLeft({
      scrollLeft: timelineScrollLeftForStartAtCenter(clips, zoom),
    });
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
          clips: (clips) =>
            packClipsFromZero([
              ...clips,
              {
                id,
                duration,
                startTime: 0,
                selected: false,
                hovered: false,
                previewImage: { url: clipPreviewUrl(id) },
              },
            ]),
        }),
        [],
      ],
      RemoveClip: ({ id }) => [
        evo(model, {
          clips: (clips) => packClipsFromZero(clips.filter((clip) => clip.id !== id)),
        }),
        [],
      ],
      SelectClip: ({ id }) => {
        if (model.suppressNextClipClick) {
          return [evo(model, { suppressNextClipClick: () => false }), []];
        }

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
        if (model.suppressNextClipClick) {
          return [evo(model, { suppressNextClipClick: () => false }), []];
        }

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
        if (
          isDragModeActive(model.clipsDragAndDrop) ||
          Option.isSome(model.maybeClipResize) ||
          Option.isSome(model.maybeTimelinePan)
        ) {
          return [model, []];
        }

        const version = model.dragHoldVersion + 1;
        return [
          evo(model, {
            dragHoldVersion: () => version,
            timelinePanInertiaVelocity: () => 0,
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
      MovedDuringClipPress: ({ clientX, clientY, timestamp }) =>
        Option.match(model.maybePendingClipPress, {
          onNone: () => [model, []],
          onSome: (press) => {
            const distance = Math.hypot(clientX - press.clientX, clientY - press.clientY);
            if (distance <= DRAG_MOVEMENT_THRESHOLD_PX) {
              return [model, []];
            }

            const nextScrollLeft = clampTimelineScrollLeft(
              model.timelineScrollLeft - (clientX - press.clientX),
              model.clips,
              model.zoom,
            );

            return [
              evo(model, {
                dragHoldVersion: (version) => version + 1,
                maybePendingClipPress: () => Option.none(),
                timelineScrollLeft: () => nextScrollLeft,
                maybeTimelinePan: () =>
                  Option.some(
                    updateTimelinePanSessionPointer(
                      initialTimelinePanSession(
                        press.clientX,
                        model.timelineScrollLeft,
                        timestamp,
                        true,
                      ),
                      clientX,
                      timestamp,
                    ),
                  ),
                suppressClickForClipId: () => Option.some(press.itemId),
                suppressNextClipClick: () => true,
              }),
              [],
            ];
          },
        }),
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
      StartedTimelinePan: ({ clientX, timestamp }) => {
        if (
          isDragModeActive(model.clipsDragAndDrop) ||
          Option.isSome(model.maybeClipResize) ||
          Option.isSome(model.maybePendingClipPress) ||
          Option.isSome(model.maybeTimelinePan)
        ) {
          return [model, []];
        }

        return [
          evo(model, {
            timelinePanInertiaVelocity: () => 0,
            maybeTimelinePan: () =>
              Option.some(initialTimelinePanSession(clientX, model.timelineScrollLeft, timestamp)),
          }),
          [],
        ];
      },
      MovedTimelinePan: ({ clientX, timestamp }) =>
        Option.match(model.maybeTimelinePan, {
          onNone: () => [model, []],
          onSome: (session) => {
            const didMove =
              session.didMove ||
              Math.abs(clientX - session.anchorClientX) > DRAG_MOVEMENT_THRESHOLD_PX;
            const nextScrollLeft = clampTimelineScrollLeft(
              session.anchorScrollLeft - (clientX - session.anchorClientX),
              model.clips,
              model.zoom,
            );

            return [
              evo(model, {
                timelineScrollLeft: () => nextScrollLeft,
                maybeTimelinePan: () =>
                  Option.some(
                    updateTimelinePanSessionPointer({ ...session, didMove }, clientX, timestamp),
                  ),
                ...(didMove ? { suppressNextClipClick: () => true } : {}),
              }),
              [],
            ];
          },
        }),
      EndedTimelinePan: () =>
        Option.match(model.maybeTimelinePan, {
          onNone: () => [model, []],
          onSome: (session) => [
            evo(model, {
              maybeTimelinePan: () => Option.none(),
              timelinePanInertiaVelocity: () =>
                session.didMove && Math.abs(session.velocityPxPerMs) >= PAN_INERTIA_MIN_VELOCITY
                  ? session.velocityPxPerMs
                  : 0,
              ...(session.didMove ? { suppressNextClipClick: () => true } : {}),
            }),
            [],
          ],
        }),
      TickTimelinePanInertia: () => {
        const velocity = model.timelinePanInertiaVelocity;
        if (Math.abs(velocity) < PAN_INERTIA_MIN_VELOCITY) {
          return [evo(model, { timelinePanInertiaVelocity: () => 0 }), []];
        }

        const unconstrainedScroll = model.timelineScrollLeft - velocity * PAN_INERTIA_FRAME_MS;
        const nextScrollLeft = clampTimelineScrollLeft(
          unconstrainedScroll,
          model.clips,
          model.zoom,
        );
        const hitBound = nextScrollLeft !== unconstrainedScroll;
        const nextVelocity = hitBound ? 0 : velocity * PAN_INERTIA_FRICTION;

        return [
          evo(model, {
            timelineScrollLeft: () => nextScrollLeft,
            timelinePanInertiaVelocity: () =>
              hitBound || Math.abs(nextVelocity) < PAN_INERTIA_MIN_VELOCITY ? 0 : nextVelocity,
          }),
          [],
        ];
      },
      SetTimelineScrollLeft: ({ scrollLeft }) => [
        evo(model, {
          timelineScrollLeft: () => clampTimelineScrollLeft(scrollLeft, model.clips, model.zoom),
        }),
        [],
      ],
      StartedClipResize: ({ clipId, edge }) => {
        if (isDragModeActive(model.clipsDragAndDrop) || Option.isSome(model.maybeClipResize)) {
          return [model, []];
        }

        const index = model.clips.findIndex((clip) => clip.id === clipId);
        if (index === -1) {
          return [model, []];
        }

        const clip = model.clips[index]!;
        if (!clip.selected) {
          return [model, []];
        }

        const anchorStartTime = clip.startTime;
        const anchorEndTime = clip.startTime + clip.duration;

        return Option.match(measureClipHorizontalEdges(clipId), {
          onNone: () => [model, []],
          onSome: (edges) => {
            const session = {
              clipId,
              clipIndex: index,
              edge,
              anchorStartTime,
              anchorEndTime,
              anchorClientX: edge === "Left" ? edges.left : edges.right,
              anchorScrollLeft: model.timelineScrollLeft,
            };

            return [
              evo(model, {
                maybeClipResize: () => Option.some(session),
                timelinePanInertiaVelocity: () => 0,
              }),
              [],
            ];
          },
        });
      },
      MovedClipResize: ({ clientX }) =>
        Option.match(model.maybeClipResize, {
          onNone: () => [model, []],
          onSome: (session) => {
            const { clips: nextClips, timeShift } = resizeClipAtPointer(
              model.clips,
              session,
              clientX,
              model.zoom,
            );
            const nextScrollLeft = clampTimelineScrollLeft(
              session.anchorScrollLeft - timeShift * model.zoom,
              nextClips,
              model.zoom,
            );

            return [
              evo(model, {
                clips: () => nextClips,
                timelineScrollLeft: () => nextScrollLeft,
              }),
              [],
            ];
          },
        }),
      EndedClipResize: () => [evo(model, { maybeClipResize: () => Option.none() }), []],
      CancelledClipResize: () => [evo(model, { maybeClipResize: () => Option.none() }), []],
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
            maybeClipResize: () => Option.none(),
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
                        return packClipsFromZero(newClips);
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

const clipResizeSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  resizePointer: entry(
    { isResizing: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isResizing: Option.isSome(model.maybeClipResize),
      }),
      dependenciesToStream: ({ isResizing }) =>
        Stream.when(
          Stream.merge(
            Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
              Stream.map((event) => MovedClipResize({ clientX: event.clientX })),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
              Stream.map(() => EndedClipResize()),
            ),
          ),
          Effect.sync(() => isResizing),
        ),
    },
  ),
  resizeEscape: entry(
    { isResizing: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isResizing: Option.isSome(model.maybeClipResize),
      }),
      dependenciesToStream: ({ isResizing }) =>
        Stream.when(
          Stream.fromEventListener<KeyboardEvent>(document, "keydown").pipe(
            Stream.filter((event) => event.key === "Escape"),
            Stream.map(() => CancelledClipResize()),
          ),
          Effect.sync(() => isResizing),
        ),
    },
  ),
}));

const clipPressSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  clipPressPointer: entry(
    { isPending: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isPending: Option.isSome(model.maybePendingClipPress),
      }),
      dependenciesToStream: ({ isPending }) =>
        Stream.when(
          Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
            Stream.map((event) =>
              MovedDuringClipPress({
                clientX: event.clientX,
                clientY: event.clientY,
                timestamp: event.timeStamp,
              }),
            ),
          ),
          Effect.sync(() => isPending),
        ),
    },
  ),
}));

const timelinePanSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  panPointer: entry(
    { isPanning: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isPanning: Option.isSome(model.maybeTimelinePan),
      }),
      dependenciesToStream: ({ isPanning }) =>
        Stream.when(
          Stream.merge(
            Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
              Stream.map((event) =>
                MovedTimelinePan({ clientX: event.clientX, timestamp: event.timeStamp }),
              ),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
              Stream.map(() => EndedTimelinePan()),
            ),
          ),
          Effect.sync(() => isPanning),
        ),
    },
  ),
}));

const timelinePanInertiaSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  panInertia: entry(
    { hasInertia: S.Boolean },
    {
      modelToDependencies: (model) => ({
        hasInertia: model.timelinePanInertiaVelocity !== 0,
      }),
      dependenciesToStream: ({ hasInertia }) =>
        Stream.when(
          Stream.fromSchedule(Schedule.spaced(`${PAN_INERTIA_FRAME_MS} millis`)).pipe(
            Stream.map(() => TickTimelinePanInertia()),
          ),
          Effect.sync(() => hasInertia),
        ),
    },
  ),
}));

const subscriptions = Subscription.aggregate<Model, Message>()(
  clipsragAndDropSubscriptions,
  clipResizeSubscriptions,
  clipPressSubscriptions,
  timelinePanSubscriptions,
  timelinePanInertiaSubscriptions,
);

const init: Runtime.ProgramInit<Model, Message> = () => {
  const zoom = 1;
  const clips = packClipsFromZero([
    {
      id: "1",
      duration: 250,
      startTime: 0,
      previewImage: { url: clipPreviewUrl("1") },
    },
    {
      id: "2",
      duration: 200,
      startTime: 0,
      previewImage: { url: clipPreviewUrl("2") },
    },
  ]);

  return [
    {
      time: 0,
      zoom,
      clips,
      clipsDragAndDrop: Ui.DragAndDrop.init({
        id: "clips-drag-and-drop",
        orientation: "Horizontal",
      }),
      dragHoldVersion: 0,
      maybePendingClipPress: Option.none(),
      maybeDragGhostAnchor: Option.none(),
      timelinePanX: 0,
      timelineScrollLeft: 0,
      maybeTimelinePan: Option.none(),
      timelinePanInertiaVelocity: 0,
      suppressClickForClipId: Option.none(),
      suppressNextClipClick: false,
      maybeClipResize: Option.none(),
    },
    [CenterTimelineAtZero({ clips, zoom })],
  ];
};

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

const clipResizeHandle = (clipId: string, edge: "Left" | "Right"): Html => {
  const h = html<Message>();

  return h.div(
    [
      h.Class(`timeline-clip-resize-handle timeline-clip-resize-handle-${edge.toLowerCase()}`),
      h.AriaHidden(true),
      h.OnPointerDown((_pointerType, button) =>
        button === LEFT_MOUSE_BUTTON
          ? Option.some(StartedClipResize({ clipId, edge }))
          : Option.none(),
      ),
    ],
    [],
  );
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
      h.Class(
        "timeline-drag-ghost relative rounded-md h-16 overflow-hidden bg-gray-700 shadow-lg shrink-0",
      ),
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

  const showResizeHandles =
    clip.selected === true &&
    !isDragModeActive(model.clipsDragAndDrop) &&
    Option.isNone(model.maybeClipResize);

  return h.keyed("li")(
    clip.id,
    [
      h.Class(`timeline-clip-layout relative${clip.selected ? " timeline-clip-selected" : ""}`),
      h.Style(clipLayoutStyle(layoutX)),
    ],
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
      ...(showResizeHandles
        ? [clipResizeHandle(clip.id, "Left"), clipResizeHandle(clip.id, "Right")]
        : []),
    ],
  );
};

const DragTimelineClip = (model: Model, clip: Clip, layoutX: number, layoutIndex: number): Html => {
  const h = html<Message>();

  const isShaking = Option.exists(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    (draggedId) => draggedId !== clip.id,
  );
  const shakeClasses = isShaking ? " timeline-clip-shake" : "";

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
            ...(isShaking
              ? {
                  animationDelay: `-${layoutIndex * TIMELINE_CLIP_SHAKE_PHASE_STEP_MS}ms`,
                }
              : {}),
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
          DragTimelineClip(
            model,
            clip,
            dragClipLayoutX(layoutIndexById.get(clip.id) ?? 0),
            layoutIndexById.get(clip.id) ?? 0,
          ),
        ),
        dropPlaceholder(
          dragClipLayoutX(layoutIndexById.get(DROP_PLACEHOLDER_ID) ?? visibleClips.length),
        ),
      ];
    },
  });

const TimeScale = (model: Model): Html => {
  const h = html<Message>();
  const extentUnits = timelineExtentUnits(model.clips);
  const seconds = timelineScaleSeconds(extentUnits);

  return h.div(
    [
      h.Class("timeline-scale timeline-pan-surface"),
      h.OnPointerDown((_pointerType, button, _screenX, _screenY, timeStamp, clientX) =>
        timelinePanPointerDown(button, clientX, timeStamp),
      ),
    ],
    [
      h.div(
        [h.Class("timeline-scale-track")],
        seconds.map((second) =>
          h.div(
            [
              h.Class("timeline-scale-tick"),
              h.Style({
                left: `${timeToLayoutX(second * TIMELINE_UNITS_PER_SECOND, model.zoom)}px`,
              }),
            ],
            [h.span([h.Class("timeline-scale-label")], [formatTimelineTimeLabel(second)])],
          ),
        ),
      ),
    ],
  );
};

const NormalTimeline = (model: Model): Html => {
  const h = html<Message>();
  const layoutIndexById = new Map(model.clips.map((clip, index) => [clip.id, index] as const));

  return h.ul(
    [
      h.Class("timeline-clips-track relative h-16"),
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
          h.Class("timeline-clips-track relative h-16"),
          h.Style(dragTimelineTrackStyle(model, clipElements.length)),
        ],
        clipElements,
      ),
    ],
  );
};

const Timeline = (model: Model): Html => {
  const h = html<Message>();
  const dragActive = isDragModeActive(model.clipsDragAndDrop);
  const contentWidth = timelineContentWidth(model.clips, model.zoom);
  const isPanning = Option.isSome(model.maybeTimelinePan);

  return h.div(
    [
      h.Class(
        `timeline-viewport overflow-hidden bg-gray-800${isPanning ? " timeline-viewport-panning" : ""}`,
      ),
    ],
    [
      h.div(
        [
          h.Class("timeline-viewport-content"),
          h.Style({
            minWidth: `${contentWidth}px`,
            transform: `translateX(${-model.timelineScrollLeft}px)`,
          }),
        ],
        [
          TimeScale(model),
          h.div(
            [h.Class("relative min-h-16 overflow-hidden")],
            [
              h.div(
                [
                  h.Class("timeline-pan-surface absolute inset-0 z-0"),
                  h.OnPointerDown((_pointerType, button, _screenX, _screenY, timeStamp, clientX) =>
                    timelinePanPointerDown(button, clientX, timeStamp),
                  ),
                ],
                [],
              ),
              h.div(
                [
                  h.Class(`${timelineLayerClass(!dragActive)} z-10`),
                  h.DataAttribute("timeline-layer", "normal"),
                ],
                [NormalTimeline(model)],
              ),
              h.div(
                [
                  h.Class(`${timelineLayerClass(dragActive)} z-10`),
                  h.DataAttribute("timeline-layer", "drag"),
                ],
                [DragTimeline(model)],
              ),
            ],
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
        ...(Option.isSome(ghostStyle(model)) ? [GhostClip(model)] : []),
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
