import { Option } from "effect";

import { DROP_PLACEHOLDER_ID } from "../constant.ts";
import type { Clip } from "../domain/clip.ts";
import {
  clampDragTimelineScrollLeft,
  clampTimelineScrollLeft,
  measureTimelinePanX as measureTimelinePanXPure,
  timelineScrollLeftForStartAtCenter,
} from "../domain/timelineLayout.ts";

export const rootFontSizePx = (): number =>
  parseFloat(getComputedStyle(document.documentElement).fontSize);

const timelineViewportElement = (): HTMLElement | null => {
  const viewport = document.querySelector(".timeline-viewport");
  return viewport instanceof HTMLElement ? viewport : null;
};

const readElementWidthPx = (element: HTMLElement): number => {
  const measured = element.clientWidth || element.getBoundingClientRect().width;
  if (measured > 0) {
    return measured;
  }

  const inlineWidth = element.style.width;
  if (inlineWidth.endsWith("px")) {
    return parseFloat(inlineWidth);
  }

  return 0;
};

export const measureTimelineViewportWidth = (): number => {
  const viewport = timelineViewportElement();
  return viewport ? readElementWidthPx(viewport) : 0;
};

export const measureTimelineViewportRect = (): { left: number; width: number } => {
  const viewport = timelineViewportElement();
  if (!viewport) {
    return { left: 0, width: 0 };
  }

  const rect = viewport.getBoundingClientRect();
  return { left: rect.left, width: readElementWidthPx(viewport) };
};

export const readTimelinePanX = (): number => {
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

export const measureGhostAnchorTop = (itemId: string): number => {
  const element = document
    .querySelector('[data-timeline-layer="normal"]')
    ?.querySelector(`[data-draggable-id="${itemId}"]`);
  return element instanceof HTMLElement ? element.getBoundingClientRect().top : 0;
};

export const measureClipHorizontalEdges = (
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

export const measureTimelinePanXFromDom = (clientX: number): number => {
  const placeholder = findDropPlaceholder();
  return measureTimelinePanXPure(
    clientX,
    readTimelinePanX(),
    placeholder ? Option.some(placeholder.getBoundingClientRect().left) : Option.none(),
    rootFontSizePx(),
  );
};

export const clampTimelineScrollLeftInViewport = (
  scrollLeft: number,
  clips: readonly Clip[],
  zoom: number,
): number => clampTimelineScrollLeft(scrollLeft, clips, zoom, measureTimelineViewportWidth());

export const clampDragTimelineScrollLeftInViewport = (
  scrollLeft: number,
  itemCount: number,
  panX: number,
): number =>
  clampDragTimelineScrollLeft(
    scrollLeft,
    itemCount,
    measureTimelineViewportWidth(),
    panX,
    rootFontSizePx(),
  );

export const timelineScrollLeftForStartAtCenterInViewport = (
  clips: readonly Clip[],
  zoom: number,
): number => timelineScrollLeftForStartAtCenter(clips, zoom, measureTimelineViewportWidth());
