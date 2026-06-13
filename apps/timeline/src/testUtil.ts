import { Option } from "effect";
import { Ui } from "foldkit";

import { packClipsFromZero, makeClip } from "./domain/clip.ts";
import type { Model } from "./model.ts";

export const createTestModel = (overrides: Partial<Model> = {}): Model => {
  const zoom = 1;
  const clips = packClipsFromZero([makeClip("1", 250), makeClip("2", 200)]);

  return {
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
    ...overrides,
  };
};
