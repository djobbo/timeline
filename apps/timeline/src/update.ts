import { Match as M, Option } from "effect";
import { Command, Ui } from "foldkit";
import { evo } from "foldkit/struct";

import { ActivateDragAfterHold, GenerateClipId, PrecomputeTimelinePan } from "./command.ts";
import { DEFAULT_CLIP_DURATION, DRAG_MOVEMENT_THRESHOLD_PX } from "./constant.ts";
import { clipPreviewUrl, packClipsFromZero, resizeClipAtPointer } from "./domain/clip.ts";
import {
  initialTimelinePanSession,
  tickTimelinePanInertia,
  updateTimelinePanSessionPointer,
} from "./domain/pan.ts";
import { isDragModeActive, timelinePanPointerDown } from "./domain/timelineLayout.ts";
import {
  clampTimelineScrollLeftInViewport,
  measureClipHorizontalEdges,
  measureTimelineViewportWidth,
} from "./dom/measure.ts";
import { GotClipsDragAndDropMessage, StartedTimelinePan, type Message } from "./message.ts";
import type { Model } from "./model.ts";
import { PAN_INERTIA_MIN_VELOCITY } from "./constant.ts";

type UpdateReturn = readonly [Model, ReadonlyArray<Command.Command<Message>>];
const withUpdateReturn = M.withReturnType<UpdateReturn>();

const timelinePanPointerDownMessage = (
  button: number,
  clientX: number,
  timestamp: number,
): Option.Option<Message> => timelinePanPointerDown(button, StartedTimelinePan, clientX, timestamp);

export const update = (model: Model, message: Message): UpdateReturn =>
  M.value(message).pipe(
    withUpdateReturn,
    M.tagsExhaustive({
      UpdatedTime: ({ time }) => [evo(model, { time: () => time }), []],
      ClickedAddClip: () => [model, [GenerateClipId({ duration: DEFAULT_CLIP_DURATION })]],
      GeneratedClipId: ({ id, duration }) => [
        evo(model, {
          clips: (clips) =>
            packClipsFromZero([
              ...clips,
              {
                id,
                duration,
                startTime: 0,
                selected: false,
                hovered: false,
                previewImage: { url: clipPreviewUrl(id) },
              },
            ]),
        }),
        [],
      ],
      ClickedRemoveClip: ({ id }) => [
        evo(model, {
          clips: (clips) => packClipsFromZero(clips.filter((clip) => clip.id !== id)),
        }),
        [],
      ],
      ClickedClip: ({ id }) => {
        if (model.suppressNextClipClick) {
          return [evo(model, { suppressNextClipClick: () => false }), []];
        }

        if (Option.exists(model.suppressClickForClipId, (suppressedId) => suppressedId === id)) {
          return [evo(model, { suppressClickForClipId: () => Option.none() }), []];
        }

        return [
          evo(model, {
            clips: (clips) =>
              clips.map((clip) => {
                if (clip.id === id) {
                  return { ...clip, selected: true };
                }
                if (clip.selected) {
                  return { ...clip, selected: false };
                }
                return clip;
              }),
          }),
          [],
        ];
      },
      ClickedTimelineBackground: () => {
        if (model.suppressNextClipClick) {
          return [evo(model, { suppressNextClipClick: () => false }), []];
        }

        if (Option.isSome(model.suppressClickForClipId)) {
          return [evo(model, { suppressClickForClipId: () => Option.none() }), []];
        }

        return [
          evo(model, {
            clips: (clips) =>
              clips.map((clip) => (clip.selected ? { ...clip, selected: false } : clip)),
          }),
          [],
        ];
      },
      PressedClip: (press) => {
        if (
          isDragModeActive(model.clipsDragAndDrop.dragState._tag) ||
          Option.isSome(model.maybeClipResize) ||
          Option.isSome(model.maybeTimelinePan)
        ) {
          return [model, []];
        }

        const version = model.dragHoldVersion + 1;
        return [
          evo(model, {
            dragHoldVersion: () => version,
            timelinePanInertiaVelocity: () => 0,
            maybePendingClipPress: () => Option.some(press),
          }),
          [
            ActivateDragAfterHold({
              version,
              itemId: press.itemId,
              clientX: press.clientX,
            }),
            PrecomputeTimelinePan({
              clientX: press.clientX,
            }),
          ],
        ];
      },
      MovedDuringClipPress: ({ clientX, clientY, timestamp }) =>
        Option.match(model.maybePendingClipPress, {
          onNone: () => [model, []],
          onSome: (press) => {
            const distance = Math.hypot(clientX - press.clientX, clientY - press.clientY);
            if (distance <= DRAG_MOVEMENT_THRESHOLD_PX) {
              return [model, []];
            }

            const nextScrollLeft = clampTimelineScrollLeftInViewport(
              model.timelineScrollLeft - (clientX - press.clientX),
              model.clips,
              model.zoom,
            );

            return [
              evo(model, {
                dragHoldVersion: (version) => version + 1,
                maybePendingClipPress: () => Option.none(),
                timelineScrollLeft: () => nextScrollLeft,
                maybeTimelinePan: () =>
                  Option.some(
                    updateTimelinePanSessionPointer(
                      initialTimelinePanSession(
                        press.clientX,
                        model.timelineScrollLeft,
                        timestamp,
                        true,
                      ),
                      clientX,
                      timestamp,
                    ),
                  ),
                suppressClickForClipId: () => Option.some(press.itemId),
                suppressNextClipClick: () => true,
              }),
              [],
            ];
          },
        }),
      ReleasedClip: () => {
        if (Option.isNone(model.maybePendingClipPress)) {
          return [model, []];
        }

        return [
          evo(model, {
            dragHoldVersion: (version) => version + 1,
            maybePendingClipPress: () => Option.none(),
            timelinePanX: () => 0,
          }),
          [],
        ];
      },
      ElapsedDragHold: ({ version, clientX, panX, ghostAnchorTop }) => {
        if (version !== model.dragHoldVersion) {
          return [model, []];
        }

        return Option.match(model.maybePendingClipPress, {
          onNone: () => [model, []],
          onSome: (press) => {
            const [nextModel, dragCommands] = update(
              evo(model, {
                maybePendingClipPress: () => Option.none(),
                maybeDragGhostAnchor: () =>
                  Option.some({ anchorTop: ghostAnchorTop, anchorClientX: clientX }),
                timelinePanX: () => panX,
                suppressClickForClipId: () => Option.some(press.itemId),
              }),
              GotClipsDragAndDropMessage({
                message: Ui.DragAndDrop.PressedDraggable({
                  itemId: press.itemId,
                  containerId: press.containerId,
                  index: press.index,
                  screenX: press.screenX,
                  screenY: press.screenY,
                }),
              }),
            );

            return [nextModel, dragCommands];
          },
        });
      },
      TimelinePanAdjusted: ({ panX }) => [evo(model, { timelinePanX: () => panX }), []],
      StartedTimelinePan: ({ clientX, timestamp }) => {
        if (
          isDragModeActive(model.clipsDragAndDrop.dragState._tag) ||
          Option.isSome(model.maybeClipResize) ||
          Option.isSome(model.maybePendingClipPress) ||
          Option.isSome(model.maybeTimelinePan)
        ) {
          return [model, []];
        }

        return [
          evo(model, {
            timelinePanInertiaVelocity: () => 0,
            maybeTimelinePan: () =>
              Option.some(initialTimelinePanSession(clientX, model.timelineScrollLeft, timestamp)),
          }),
          [],
        ];
      },
      MovedTimelinePan: ({ clientX, timestamp }) =>
        Option.match(model.maybeTimelinePan, {
          onNone: () => [model, []],
          onSome: (session) => {
            const didMove =
              session.didMove ||
              Math.abs(clientX - session.anchorClientX) > DRAG_MOVEMENT_THRESHOLD_PX;
            const nextScrollLeft = clampTimelineScrollLeftInViewport(
              session.anchorScrollLeft - (clientX - session.anchorClientX),
              model.clips,
              model.zoom,
            );

            return [
              evo(model, {
                timelineScrollLeft: () => nextScrollLeft,
                maybeTimelinePan: () =>
                  Option.some(
                    updateTimelinePanSessionPointer({ ...session, didMove }, clientX, timestamp),
                  ),
                ...(didMove ? { suppressNextClipClick: () => true } : {}),
              }),
              [],
            ];
          },
        }),
      EndedTimelinePan: () =>
        Option.match(model.maybeTimelinePan, {
          onNone: () => [model, []],
          onSome: (session) => [
            evo(model, {
              maybeTimelinePan: () => Option.none(),
              timelinePanInertiaVelocity: () =>
                session.didMove && Math.abs(session.velocityPxPerMs) >= PAN_INERTIA_MIN_VELOCITY
                  ? session.velocityPxPerMs
                  : 0,
              ...(session.didMove ? { suppressNextClipClick: () => true } : {}),
            }),
            [],
          ],
        }),
      TickTimelinePanInertia: () => {
        const result = tickTimelinePanInertia(
          model.timelineScrollLeft,
          model.timelinePanInertiaVelocity,
          model.clips,
          model.zoom,
          measureTimelineViewportWidth(),
        );

        return [
          evo(model, {
            timelineScrollLeft: () => result.scrollLeft,
            timelinePanInertiaVelocity: () => result.velocity,
          }),
          [],
        ];
      },
      SetTimelineScrollLeft: ({ scrollLeft }) => [
        evo(model, {
          timelineScrollLeft: () =>
            clampTimelineScrollLeftInViewport(scrollLeft, model.clips, model.zoom),
        }),
        [],
      ],
      ClickedClipResizeHandle: ({ clipId, edge }) => {
        if (
          isDragModeActive(model.clipsDragAndDrop.dragState._tag) ||
          Option.isSome(model.maybeClipResize)
        ) {
          return [model, []];
        }

        const index = model.clips.findIndex((clip) => clip.id === clipId);
        if (index === -1) {
          return [model, []];
        }

        const clip = model.clips[index]!;
        if (!clip.selected) {
          return [model, []];
        }

        const anchorStartTime = clip.startTime;
        const anchorEndTime = clip.startTime + clip.duration;

        return Option.match(measureClipHorizontalEdges(clipId), {
          onNone: () => [model, []],
          onSome: (edges) => [
            evo(model, {
              maybeClipResize: () =>
                Option.some({
                  clipId,
                  clipIndex: index,
                  edge,
                  anchorStartTime,
                  anchorEndTime,
                  anchorClientX: edge === "Left" ? edges.left : edges.right,
                  anchorScrollLeft: model.timelineScrollLeft,
                }),
              timelinePanInertiaVelocity: () => 0,
            }),
            [],
          ],
        });
      },
      MovedClipResize: ({ clientX }) =>
        Option.match(model.maybeClipResize, {
          onNone: () => [model, []],
          onSome: (session) => {
            const { clips: nextClips, timeShift } = resizeClipAtPointer(
              model.clips,
              session,
              clientX,
              model.zoom,
            );
            const nextScrollLeft = clampTimelineScrollLeftInViewport(
              session.anchorScrollLeft - timeShift * model.zoom,
              nextClips,
              model.zoom,
            );

            return [
              evo(model, {
                clips: () => nextClips,
                timelineScrollLeft: () => nextScrollLeft,
              }),
              [],
            ];
          },
        }),
      EndedClipResize: () => [evo(model, { maybeClipResize: () => Option.none() }), []],
      CancelledClipResize: () => [evo(model, { maybeClipResize: () => Option.none() }), []],
      GotClipsDragAndDropMessage: ({ message: dragMessage }) => {
        const [nextDragAndDrop, dragCommands, maybeOutMessage] = Ui.DragAndDrop.update(
          model.clipsDragAndDrop,
          dragMessage,
        );

        const mappedCommands = Command.mapMessages(dragCommands, (message) =>
          GotClipsDragAndDropMessage({ message }),
        );

        const clearDragSession = (nextModel: Model) =>
          evo(nextModel, {
            suppressClickForClipId: () => Option.none(),
            maybeDragGhostAnchor: () => Option.none(),
            timelinePanX: () => 0,
            maybeClipResize: () => Option.none(),
          });

        return Option.match(maybeOutMessage, {
          onNone: () => [evo(model, { clipsDragAndDrop: () => nextDragAndDrop }), mappedCommands],
          onSome: (outMessage) =>
            M.value(outMessage).pipe(
              withUpdateReturn,
              M.tagsExhaustive({
                Reordered: ({ itemId, fromIndex, toIndex }) => [
                  clearDragSession(
                    evo(model, {
                      clips: (clips) => {
                        const clip = clips.find((clip) => clip.id === itemId);
                        if (!clip) {
                          return clips;
                        }
                        const newClips = [...clips];
                        newClips.splice(fromIndex, 1);
                        newClips.splice(toIndex, 0, clip);
                        return packClipsFromZero(newClips);
                      },
                      clipsDragAndDrop: () => nextDragAndDrop,
                    }),
                  ),
                  mappedCommands,
                ],
                Cancelled: () => [
                  clearDragSession(evo(model, { clipsDragAndDrop: () => nextDragAndDrop })),
                  mappedCommands,
                ],
              }),
            ),
        });
      },
    }),
  );

export { timelinePanPointerDownMessage };
