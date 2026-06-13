import { Option } from "effect";
import { Runtime, Ui } from "foldkit";

import { CenterTimelineAtZero } from "./command.ts";
import { clipPreviewUrl, packClipsFromZero } from "./domain/clip.ts";
import { Message } from "./message.ts";
import { Model } from "./model.ts";
import { subscriptions } from "./subscription.ts";
import { update } from "./update.ts";
import { view } from "./view/index.ts";

export const init: Runtime.ProgramInit<Model, Message> = () => {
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
      timelineDragScrollLeft: 0,
      maybeTimelinePan: Option.none(),
      timelinePanInertiaVelocity: 0,
      suppressClickForClipId: Option.none(),
      suppressNextClipClick: false,
      maybeClipResize: Option.none(),
    },
    [CenterTimelineAtZero({ clips, zoom })],
  ];
};

export { Message, Model, subscriptions, update, view };
export { createTestModel } from "./testUtil.ts";
export { dragTimelineTrackStyle, ghostStyle } from "./view/index.ts";

export {
  ClickedAddClip,
  ClickedClip,
  ClickedRemoveClip,
  ClickedTimelineBackground,
  ElapsedDragHold,
  EndedClipResize,
  EndedTimelinePan,
  GeneratedClipId,
  GotClipsDragAndDropMessage,
  MovedClipResize,
  MovedDuringClipPress,
  MovedTimelinePan,
  PressedClip,
  ReleasedClip,
  SetTimelineScrollLeft,
  StartedTimelinePan,
  TickDragEdgeAutoScroll,
  TickTimelinePanInertia,
} from "./message.ts";

// Backward-compatible aliases for story tests
export {
  ClickedAddClip as AddClip,
  ClickedClip as SelectClip,
  ClickedRemoveClip as RemoveClip,
  ClickedTimelineBackground as DeselectAllClips,
  GotClipsDragAndDropMessage as DragAndDropClip,
} from "./message.ts";
