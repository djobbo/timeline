import { Option } from "effect";

import {
  DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
  DRAG_EDGE_AUTO_SCROLL_EXPONENT,
  DRAG_EDGE_AUTO_SCROLL_MAX_SPEED,
} from "../constant.ts";
import { clampDragTimelineScrollLeft } from "./timelineLayout.ts";

export type DragEdgeDropTarget = {
  readonly containerId: string;
  readonly index: number;
};

export const dragEdgeAutoScrollFactor = (
  distanceFromEdge: number,
  edgePixels = DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
  exponent = DRAG_EDGE_AUTO_SCROLL_EXPONENT,
): number | null => {
  const clampedDistance = Math.max(0, distanceFromEdge);
  if (clampedDistance >= edgePixels) {
    return null;
  }

  const proximity = 1 - clampedDistance / edgePixels;
  return Math.pow(proximity, exponent);
};

export const dragEdgeAutoScrollDelta = (
  clientX: number,
  viewportLeft: number,
  viewportWidth: number,
  edgePixels = DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
  maxSpeed = DRAG_EDGE_AUTO_SCROLL_MAX_SPEED,
  exponent = DRAG_EDGE_AUTO_SCROLL_EXPONENT,
): number => {
  if (viewportWidth <= 0) {
    return 0;
  }

  const distanceFromLeft = clientX - viewportLeft;
  const distanceFromRight = viewportLeft + viewportWidth - clientX;

  const leftFactor = dragEdgeAutoScrollFactor(distanceFromLeft, edgePixels, exponent);
  if (leftFactor !== null) {
    return -maxSpeed * leftFactor;
  }

  const rightFactor = dragEdgeAutoScrollFactor(distanceFromRight, edgePixels, exponent);
  if (rightFactor !== null) {
    return maxSpeed * rightFactor;
  }

  return 0;
};

export const maybeDragEdgeDropTarget = (
  clientX: number,
  viewportLeft: number,
  viewportWidth: number,
  containerId: string,
  visibleClipCount: number,
  edgePixels = DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
): DragEdgeDropTarget | null => {
  if (viewportWidth <= 0) {
    return null;
  }

  const distanceFromLeft = clientX - viewportLeft;
  const distanceFromRight = viewportLeft + viewportWidth - clientX;

  if (distanceFromLeft < edgePixels) {
    return { containerId, index: 0 };
  }

  if (distanceFromRight < edgePixels) {
    return { containerId, index: visibleClipCount };
  }

  // pointer past the viewport edge still counts as an edge hover
  if (clientX < viewportLeft) {
    return { containerId, index: 0 };
  }

  if (clientX > viewportLeft + viewportWidth) {
    return { containerId, index: visibleClipCount };
  }

  return null;
};

export const nextDragEdgeAutoScroll = (
  dragScrollLeft: number,
  panX: number,
  clientX: number,
  viewportLeft: number,
  viewportWidth: number,
  itemCount: number,
  rootFontSize = 16,
): { nextDragScrollLeft: number; appliedDelta: number } => {
  const delta = dragEdgeAutoScrollDelta(clientX, viewportLeft, viewportWidth);
  const nextDragScrollLeft = clampDragTimelineScrollLeft(
    dragScrollLeft + delta,
    itemCount,
    viewportWidth,
    panX,
    rootFontSize,
  );

  return {
    nextDragScrollLeft,
    appliedDelta: nextDragScrollLeft - dragScrollLeft,
  };
};

export const patchDragPointerAtEdges = (
  clientX: number,
  viewportLeft: number,
  viewportWidth: number,
  containerId: string,
  visibleClipCount: number,
): Option.Option<DragEdgeDropTarget> => {
  const target = maybeDragEdgeDropTarget(
    clientX,
    viewportLeft,
    viewportWidth,
    containerId,
    visibleClipCount,
  );

  return target === null ? Option.none() : Option.some(target);
};
