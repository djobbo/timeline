import {
  PAN_INERTIA_FRAME_MS,
  PAN_INERTIA_FRICTION,
  PAN_INERTIA_MIN_VELOCITY,
  PAN_VELOCITY_SAMPLE_MAX_MS,
} from "../constant.ts";
import type { Clip } from "./clip.ts";
import { clampTimelineScrollLeft } from "./timelineLayout.ts";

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
