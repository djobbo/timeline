import { Schema as S } from "effect";
import { Ui } from "foldkit";
import { m } from "foldkit/message";

export const UpdatedTime = m("UpdatedTime", { time: S.Number });
export const ClickedAddClip = m("ClickedAddClip");
export const GeneratedClipId = m("GeneratedClipId", { id: S.String, duration: S.Number });
export const ClickedRemoveClip = m("ClickedRemoveClip", { id: S.String });
export const ClickedClip = m("ClickedClip", { id: S.String });
export const ClickedTimelineBackground = m("ClickedTimelineBackground");
export const PressedClip = m("PressedClip", {
  itemId: S.String,
  containerId: S.String,
  index: S.Number,
  screenX: S.Number,
  screenY: S.Number,
  clientX: S.Number,
  clientY: S.Number,
});
export const ReleasedClip = m("ReleasedClip");
export const ElapsedDragHold = m("ElapsedDragHold", {
  version: S.Number,
  clientX: S.Number,
  panX: S.Number,
  ghostAnchorTop: S.Number,
});
export const GotClipsDragAndDropMessage = m("GotClipsDragAndDropMessage", {
  message: Ui.DragAndDrop.Message,
});
export const TimelinePanAdjusted = m("TimelinePanAdjusted", { panX: S.Number });
export const StartedTimelinePan = m("StartedTimelinePan", {
  clientX: S.Number,
  timestamp: S.Number,
});
export const MovedTimelinePan = m("MovedTimelinePan", { clientX: S.Number, timestamp: S.Number });
export const EndedTimelinePan = m("EndedTimelinePan");
export const TickTimelinePanInertia = m("TickTimelinePanInertia");
export const SetTimelineScrollLeft = m("SetTimelineScrollLeft", { scrollLeft: S.Number });
export const MovedDuringClipPress = m("MovedDuringClipPress", {
  clientX: S.Number,
  clientY: S.Number,
  timestamp: S.Number,
});
export const ClickedClipResizeHandle = m("ClickedClipResizeHandle", {
  clipId: S.String,
  edge: S.Literals(["Left", "Right"]),
});
export const MovedClipResize = m("MovedClipResize", { clientX: S.Number });
export const EndedClipResize = m("EndedClipResize");
export const CancelledClipResize = m("CancelledClipResize");
export const TickDragEdgeAutoScroll = m("TickDragEdgeAutoScroll");

export const Message = S.Union([
  UpdatedTime,
  ClickedAddClip,
  GeneratedClipId,
  ClickedRemoveClip,
  ClickedClip,
  ClickedTimelineBackground,
  PressedClip,
  ReleasedClip,
  ElapsedDragHold,
  GotClipsDragAndDropMessage,
  TimelinePanAdjusted,
  StartedTimelinePan,
  MovedTimelinePan,
  EndedTimelinePan,
  TickTimelinePanInertia,
  SetTimelineScrollLeft,
  MovedDuringClipPress,
  ClickedClipResizeHandle,
  MovedClipResize,
  EndedClipResize,
  CancelledClipResize,
  TickDragEdgeAutoScroll,
]);
export type Message = typeof Message.Type;
