import { Schema as S } from "effect";
import { Ui } from "foldkit";

import { Clip } from "./domain/clip.ts";

export const PendingClipPress = S.Struct({
  itemId: S.String,
  containerId: S.String,
  index: S.Number,
  screenX: S.Number,
  screenY: S.Number,
  clientX: S.Number,
  clientY: S.Number,
});

export const DragGhostAnchor = S.Struct({
  anchorTop: S.Number,
  anchorClientX: S.Number,
});

export const TimelinePanSession = S.Struct({
  anchorClientX: S.Number,
  anchorScrollLeft: S.Number,
  didMove: S.Boolean,
  lastClientX: S.Number,
  lastTimestamp: S.Number,
  velocityPxPerMs: S.Number,
});

export const ClipResizeEdge = S.Literals(["Left", "Right"]);

export const ClipResizeSession = S.Struct({
  clipId: S.String,
  clipIndex: S.Number,
  edge: ClipResizeEdge,
  anchorStartTime: S.Number,
  anchorEndTime: S.Number,
  anchorClientX: S.Number,
  anchorScrollLeft: S.Number,
});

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
  timelineDragScrollLeft: S.Number,
  maybeTimelinePan: S.Option(TimelinePanSession),
  timelinePanInertiaVelocity: S.Number,
  suppressClickForClipId: S.Option(S.String),
  suppressNextClipClick: S.Boolean,
  maybeClipResize: S.Option(ClipResizeSession),
});
export type Model = typeof Model.Type;

export { Clip };
