import { Option } from "effect";

import {
  DRAG_CLIP_WIDTH_REM,
  DROP_PLACEHOLDER_ID,
  GHOST_GRAB_RATIO_X,
  LEFT_MOUSE_BUTTON,
  TIMELINE_CLIP_GAP_PX,
  TIMELINE_CLIP_PADDING_X_PX,
  TIMELINE_UNITS_PER_SECOND,
} from "../constant.ts";
import type { Clip } from "./clip.ts";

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

export const timelineScrollLeftForClipStartAtPointer = (
  clips: readonly Clip[],
  clipIndex: number,
  clientX: number,
  viewportLeft: number,
  zoom: number,
  viewportWidth: number,
): number => {
  const clipStartX = normalClipLayoutX(clips, clipIndex, zoom);
  const idealScrollLeft = clipStartX - (clientX - viewportLeft);
  const minScrollLeft = timelineEndLayoutX(clips, zoom) - viewportWidth;

  return Math.max(minScrollLeft, idealScrollLeft);
};

export const dragPointerClientX = (
  dragState: { readonly _tag: string; readonly current?: { readonly clientX: number } },
  anchorClientX: number,
): number => (dragState._tag === "Dragging" ? dragState.current!.clientX : anchorClientX);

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

export const dragPlaceholderLayoutX = (
  visibleClipIds: readonly string[],
  targetIndex: number,
  rootFontSize = 16,
): number => {
  const layoutIndexById = dragTrackLayoutIndexes(visibleClipIds, targetIndex);
  return dragClipLayoutX(
    layoutIndexById.get(DROP_PLACEHOLDER_ID) ?? visibleClipIds.length,
    rootFontSize,
  );
};

export const initialDragTimelinePanX = (
  clientX: number,
  placeholderLayoutX: number,
  viewportLeft: number,
  rootFontSize = 16,
): number => {
  const { width } = dragClipSizePx(rootFontSize);
  return clientX - viewportLeft - placeholderLayoutX - GHOST_GRAB_RATIO_X * width;
};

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
  return `timeline-layer ${stateClass} absolute inset-0`;
};

export const dragTimelineScrollBounds = (
  itemCount: number,
  viewportWidth: number,
  panX: number,
  rootFontSize = 16,
): { minScrollLeft: number; maxScrollLeft: number } => {
  const contentWidth = dragTrackContentWidth(itemCount, rootFontSize);

  return {
    minScrollLeft: 0,
    maxScrollLeft: Math.max(0, panX + contentWidth - viewportWidth),
  };
};

export const clampDragTimelineScrollLeft = (
  scrollLeft: number,
  itemCount: number,
  viewportWidth: number,
  panX: number,
  rootFontSize = 16,
): number => {
  const { minScrollLeft, maxScrollLeft } = dragTimelineScrollBounds(
    itemCount,
    viewportWidth,
    panX,
    rootFontSize,
  );

  return Math.min(Math.max(minScrollLeft, scrollLeft), maxScrollLeft);
};

export const dragTimelineLayerScrollX = (frozenScrollLeft: number): number => frozenScrollLeft;

export const dragTimelineTrackPanX = (panX: number, dragScrollLeft: number): number =>
  panX - dragScrollLeft;

export const dragTrackItemCount = (clipCount: number): number => clipCount;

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
