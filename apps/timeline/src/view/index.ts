import { Option } from "effect";
import { html } from "foldkit/html";

import { TIMELINE_UNITS_PER_SECOND } from "../constant.ts";
import {
  dragTimelineLayerScrollX,
  formatTimelineTimeLabel,
  isDragModeActive,
  timeToLayoutX,
  timelineContentWidth,
  timelineExtentUnits,
  timelineLayerClass,
  timelineScaleSeconds,
} from "../domain/timelineLayout.ts";
import { ClickedAddClip, type Message } from "../message.ts";
import type { Model } from "../model.ts";
import { timelinePanPointerDownMessage } from "../update.ts";
import { DragTimeline, NormalTimeline } from "./clip.ts";
import { GhostClip, ghostStyle } from "./ghost.ts";

const TimeScale = (model: Model) => {
  const h = html<Message>();
  const extentUnits = timelineExtentUnits(model.clips);
  const seconds = timelineScaleSeconds(extentUnits);

  return h.div(
    [
      h.Class("timeline-scale timeline-pan-surface"),
      h.OnPointerDown((_pointerType, button, _screenX, _screenY, timeStamp, clientX) =>
        timelinePanPointerDownMessage(button, clientX, timeStamp),
      ),
    ],
    [
      h.div(
        [h.Class("timeline-scale-track")],
        seconds.map((second) =>
          h.div(
            [
              h.Class("timeline-scale-tick"),
              h.Style({
                left: `${timeToLayoutX(second * TIMELINE_UNITS_PER_SECOND, model.zoom)}px`,
              }),
            ],
            [h.span([h.Class("timeline-scale-label")], [formatTimelineTimeLabel(second)])],
          ),
        ),
      ),
    ],
  );
};

const Timeline = (model: Model) => {
  const h = html<Message>();
  const dragActive = isDragModeActive(model.clipsDragAndDrop.dragState._tag);
  const contentWidth = timelineContentWidth(model.clips, model.zoom);
  const isPanning = Option.isSome(model.maybeTimelinePan);

  return h.div(
    [
      h.Class(
        `timeline-viewport overflow-hidden bg-gray-800${isPanning ? " timeline-viewport-panning" : ""}`,
      ),
    ],
    [
      h.div(
        [
          h.Class("timeline-viewport-content"),
          h.Style({
            minWidth: `${contentWidth}px`,
            transform: `translateX(${-model.timelineScrollLeft}px)`,
          }),
        ],
        [
          TimeScale(model),
          h.div(
            [h.Class("relative min-h-16")],
            [
              h.div(
                [
                  h.Class("timeline-pan-surface absolute inset-0 z-0"),
                  h.OnPointerDown((_pointerType, button, _screenX, _screenY, timeStamp, clientX) =>
                    timelinePanPointerDownMessage(button, clientX, timeStamp),
                  ),
                ],
                [],
              ),
              h.div(
                [
                  h.Class(`${timelineLayerClass(!dragActive)} z-10`),
                  h.DataAttribute("timeline-layer", "normal"),
                  h.AriaHidden(dragActive),
                ],
                [NormalTimeline(model)],
              ),
              h.div(
                [
                  h.Class(`${timelineLayerClass(dragActive)} z-10`),
                  h.DataAttribute("timeline-layer", "drag"),
                  ...(dragActive
                    ? [
                        h.Style({
                          transform: `translateX(${dragTimelineLayerScrollX(model.timelineScrollLeft)}px)`,
                        }),
                      ]
                    : []),
                ],
                [DragTimeline(model)],
              ),
            ],
          ),
        ],
      ),
    ],
  );
};

export const view = (model: Model) => {
  const h = html<Message>();

  return {
    title: `Timeline: ${model.time} (${model.clips.length} clips)`,
    body: h.div(
      [h.Class("timeline")],
      [
        h.header(
          [h.Class("timeline-header")],
          [
            h.h1([h.Class("timeline-title")], ["Timeline"]),
            h.button([h.Class("timeline-add-clip"), h.OnClick(ClickedAddClip())], ["Add Clip"]),
          ],
        ),
        h.div([h.Class("timeline-time")], [model.time.toString()]),
        Timeline(model),
        ...(Option.isSome(ghostStyle(model)) ? [GhostClip(model)] : []),
      ],
    ),
  };
};

export { dragTimelineTrackStyle } from "./clip.ts";
export { ghostStyle } from "./ghost.ts";
