import { Option } from "effect";

import {
  DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
  DRAG_EDGE_AUTO_SCROLL_EXPONENT,
  DRAG_EDGE_AUTO_SCROLL_MAX_SPEED,
} from "../constant.ts";

export type DragEdgeDropTarget = {
  readonly containerId: string;
  readonly index: number;
};

export const dragEdgeAutoScrollFactor = (
  distanceFromEdge: number,
  edgePixels = DRAG_EDGE_AUTO_SCROLL_EDGE_PX,
  exponent = DRAG_EDGE_AUTO_SCROLL_EXPONENT,
): number | null => {
  if (distanceFromEdge < 0 || distanceFromEdge >= edgePixels) {
    return null;
  }

  const proximity = 1 - distanceFromEdge / edgePixels;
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

  return null;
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
