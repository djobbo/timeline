import { Option } from "effect";

export const DRAG_HOLD_MS = 100;
export const DRAG_MOVEMENT_THRESHOLD_PX = 5;
export const PAN_INERTIA_FRICTION = 0.92;
export const PAN_INERTIA_MIN_VELOCITY = 0.02;
export const PAN_INERTIA_FRAME_MS = 16;
export const PAN_VELOCITY_SAMPLE_MAX_MS = 50;
export const TIMELINE_CLIP_SHAKE_PHASE_STEP_MS = 45;
export const DRAG_CLIP_WIDTH_REM = 3.5;
export const DRAG_CLIP_WIDTH = `${DRAG_CLIP_WIDTH_REM}rem`;
export const LEFT_MOUSE_BUTTON = 0;
export const TIMELINE_CLIP_GAP_PX = 4;
export const TIMELINE_CLIP_PADDING_X_PX = 16;
export const TIMELINE_UNITS_PER_SECOND = 100;
export const MIN_CLIP_DURATION = 40;
export const GHOST_GRAB_RATIO_X = 0.5;
export const DROP_PLACEHOLDER_ID = "drop-placeholder";

export type Clip = {
  readonly id: string;
  readonly duration: number;
  readonly startTime: number;
  readonly selected?: boolean;
  readonly hovered?: boolean;
  readonly previewImage: { readonly url: string };
};

export type ClipResizeSession = {
  readonly clipId: string;
  readonly clipIndex: number;
  readonly edge: "Left" | "Right";
  readonly anchorStartTime: number;
  readonly anchorEndTime: number;
  readonly anchorClientX: number;
  readonly anchorScrollLeft: number;
};

export type TimelinePanSession = {
  readonly anchorClientX: number;
  readonly anchorScrollLeft: number;
  readonly didMove: boolean;
  readonly lastClientX: number;
  readonly lastTimestamp: number;
  readonly velocityPxPerMs: number;
};

export const initialTimelinePanSession = (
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

export const updateTimelinePanSessionPointer = (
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

export const packClipsFromZero = (clips: readonly Clip[]): Clip[] => {
  let startTime = 0;
  return clips.map((clip) => {
    const packed = { ...clip, startTime };
    startTime += clip.duration;
    return packed;
  });
};

export const normalizeFirstClipStartTime = (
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

export const repackClipsForward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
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

export const repackClipsBackward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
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

export const resizeClipAtPointer = (
  clips: readonly Clip[],
  session: ClipResizeSession,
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

export const timeToLayoutX = (timeUnits: number, zoom: number): number =>
  TIMELINE_CLIP_PADDING_X_PX + timeUnits * zoom;

export const timelineExtentUnits = (clips: readonly Clip[]): number => {
  if (clips.length === 0) {
    return TIMELINE_UNITS_PER_SECOND * 5;
  }

  return clips.reduce((maxEnd, clip) => Math.max(maxEnd, clip.startTime + clip.duration), 0);
};

export const timelineScaleWidth = (clips: readonly Clip[], zoom: number): number =>
  timeToLayoutX(timelineExtentUnits(clips), zoom) + TIMELINE_CLIP_PADDING_X_PX;

export const timelineScaleSeconds = (extentUnits: number): readonly number[] => {
  const totalSeconds = Math.ceil(extentUnits / TIMELINE_UNITS_PER_SECOND);
  const seconds: number[] = [];
  for (let second = 0; second <= totalSeconds; second++) {
    seconds.push(second);
  }
  return seconds;
};

export const formatTimelineTimeLabel = (seconds: number): string => `${seconds}s`;

export const normalClipLayoutX = (clips: readonly Clip[], index: number, zoom: number): number => {
  const clip = clips[index]!;
  return TIMELINE_CLIP_PADDING_X_PX + clip.startTime * zoom + index * TIMELINE_CLIP_GAP_PX;
};

export const normalTrackContentWidth = (clips: readonly Clip[], zoom: number): number => {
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

export const timelineContentWidth = (clips: readonly Clip[], zoom: number): number =>
  Math.max(normalTrackContentWidth(clips, zoom), timelineScaleWidth(clips, zoom));

export const dragClipSizePx = (rootFontSize = 16): { width: number; height: number } => ({
  width: rootFontSize * DRAG_CLIP_WIDTH_REM,
  height: rootFontSize * DRAG_CLIP_WIDTH_REM,
});

export const dragClipLayoutX = (index: number, rootFontSize = 16): number => {
  const { width } = dragClipSizePx(rootFontSize);
  return TIMELINE_CLIP_PADDING_X_PX + index * (width + TIMELINE_CLIP_GAP_PX);
};

export const dragTrackContentWidth = (itemCount: number, rootFontSize = 16): number => {
  if (itemCount === 0) {
    return TIMELINE_CLIP_PADDING_X_PX * 2;
  }
  const { width } = dragClipSizePx(rootFontSize);
  return (
    TIMELINE_CLIP_PADDING_X_PX * 2 + itemCount * width + (itemCount - 1) * TIMELINE_CLIP_GAP_PX
  );
};

export const clipLayoutStyle = (layoutX: number): Record<string, string> => ({
  transform: `translateX(${layoutX}px)`,
});

export const timelineEndLayoutX = (clips: readonly Clip[], zoom: number): number => {
  if (clips.length === 0) {
    return timeToLayoutX(TIMELINE_UNITS_PER_SECOND * 5, zoom);
  }

  const lastIndex = clips.length - 1;
  const lastClip = clips[lastIndex]!;
  return normalClipLayoutX(clips, lastIndex, zoom) + lastClip.duration * zoom;
};

export const timelineScrollBounds = (
  clips: readonly Clip[],
  zoom: number,
  viewportWidth: number,
): { minScrollLeft: number; maxScrollLeft: number } => {
  const viewportCenter = viewportWidth / 2;
  const startX = timeToLayoutX(0, zoom);
  const endX = timelineEndLayoutX(clips, zoom);

  return {
    minScrollLeft: startX - viewportCenter,
    maxScrollLeft: endX - viewportCenter,
  };
};

export const clampTimelineScrollLeft = (
  scrollLeft: number,
  clips: readonly Clip[],
  zoom: number,
  viewportWidth: number,
): number => {
  const { minScrollLeft, maxScrollLeft } = timelineScrollBounds(clips, zoom, viewportWidth);
  return Math.min(Math.max(minScrollLeft, scrollLeft), maxScrollLeft);
};

export const timelineScrollLeftForStartAtCenter = (
  clips: readonly Clip[],
  zoom: number,
  viewportWidth: number,
): number => {
  const startX = timeToLayoutX(0, zoom);
  const viewportCenter = viewportWidth / 2;
  return clampTimelineScrollLeft(startX - viewportCenter, clips, zoom, viewportWidth);
};

export const measureTimelinePanX = (
  clientX: number,
  trackPanX: number,
  placeholderLeft: Option.Option<number>,
  rootFontSize = 16,
): number =>
  Option.match(placeholderLeft, {
    onNone: () => trackPanX,
    onSome: (left) => {
      const { width } = dragClipSizePx(rootFontSize);
      const grabPointViewportX = left + GHOST_GRAB_RATIO_X * width;
      return trackPanX + (clientX - grabPointViewportX);
    },
  });

export const timelinePanPointerDown = <Message>(
  button: number,
  startedTimelinePan: (args: { clientX: number; timestamp: number }) => Message,
  clientX: number,
  timestamp: number,
): Option.Option<Message> =>
  button === LEFT_MOUSE_BUTTON
    ? Option.some(startedTimelinePan({ clientX, timestamp }))
    : Option.none();

export const isDragModeActive = (dragStateTag: string): boolean => dragStateTag !== "Idle";

export const timelineLayerClass = (active: boolean): string => {
  const stateClass = active ? "timeline-layer-active" : "timeline-layer-inactive";
  return `timeline-layer ${stateClass} absolute inset-0 overflow-hidden`;
};

export const dragSourceIndex = (dragState: {
  readonly _tag: string;
  readonly index?: number;
  readonly sourceIndex?: number;
}): number => {
  switch (dragState._tag) {
    case "Pending":
      return dragState.index ?? 0;
    case "Dragging":
    case "KeyboardDragging":
      return dragState.sourceIndex ?? 0;
    default:
      return 0;
  }
};

export const dragTrackLayoutIndexes = (
  visibleClipIds: readonly string[],
  targetIndex: number,
): ReadonlyMap<string, number> => {
  const visualItems = [...visibleClipIds];
  visualItems.splice(Math.min(targetIndex, visualItems.length), 0, DROP_PLACEHOLDER_ID);
  return new Map(visualItems.map((id, index) => [id, index] as const));
};

export const ghostPositionStyle = (
  clientX: number,
  anchorTop: number,
  rootFontSize = 16,
): Record<string, string> => {
  const { width } = dragClipSizePx(rootFontSize);
  return {
    position: "fixed",
    top: "0",
    left: "0",
    transform: `translate3d(${clientX - width / 2}px, ${anchorTop}px, 0)`,
    "pointer-events": "none",
    "z-index": "9999",
  };
};

export const clipPreviewUrl = (id: string): string =>
  `https://picsum.photos/seed/${encodeURIComponent(id)}/1080/1080`;

export const makeClip = (
  id: string,
  duration: number,
  overrides: Partial<Omit<Clip, "id" | "duration">> = {},
): Clip => ({
  id,
  duration,
  startTime: 0,
  previewImage: { url: clipPreviewUrl(id) },
  ...overrides,
});

export const tickTimelinePanInertia = (
  scrollLeft: number,
  velocity: number,
  clips: readonly Clip[],
  zoom: number,
  viewportWidth: number,
): { scrollLeft: number; velocity: number } => {
  if (Math.abs(velocity) < PAN_INERTIA_MIN_VELOCITY) {
    return { scrollLeft, velocity: 0 };
  }

  const unconstrainedScroll = scrollLeft - velocity * PAN_INERTIA_FRAME_MS;
  const nextScrollLeft = clampTimelineScrollLeft(unconstrainedScroll, clips, zoom, viewportWidth);
  const hitBound = nextScrollLeft !== unconstrainedScroll;
  const nextVelocity = hitBound ? 0 : velocity * PAN_INERTIA_FRICTION;

  return {
    scrollLeft: nextScrollLeft,
    velocity: hitBound || Math.abs(nextVelocity) < PAN_INERTIA_MIN_VELOCITY ? 0 : nextVelocity,
  };
};
