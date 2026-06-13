import { Match as M, Option, pipe } from "effect";
import { Ui } from "foldkit";
import { html, type Html } from "foldkit/html";

import {
  DRAG_CLIP_WIDTH,
  DROP_PLACEHOLDER_ID,
  LEFT_MOUSE_BUTTON,
  TIMELINE_CLIP_SHAKE_PHASE_STEP_MS,
  TIMELINE_CLIPS_CONTAINER_ID,
} from "../constant.ts";
import type { Clip } from "../domain/clip.ts";
import {
  clipLayoutStyle,
  dragClipLayoutX,
  dragSourceIndex,
  dragTimelineTrackPanX,
  dragTrackContentWidth,
  dragTrackLayoutIndexes,
  isDragModeActive,
  normalClipLayoutX,
  normalTrackContentWidth,
} from "../domain/timelineLayout.ts";
import { rootFontSizePx } from "../dom/measure.ts";
import {
  ClickedClip,
  ClickedClipResizeHandle,
  ClickedTimelineBackground,
  GotClipsDragAndDropMessage,
  PressedClip,
  ReleasedClip,
  type Message,
} from "../message.ts";
import type { Model } from "../model.ts";

const dragClipLayoutXInViewport = (index: number): number =>
  dragClipLayoutX(index, rootFontSizePx());

const dragTrackContentWidthInViewport = (itemCount: number): number =>
  dragTrackContentWidth(itemCount, rootFontSizePx());

const ClipPreviewImage = (clip: Clip): Html => {
  const h = html<Message>();

  return h.img([
    h.Class("timeline-clip-preview"),
    h.Src(clip.previewImage.url),
    h.Alt(`Clip ${clip.id}`),
    h.Draggable(false),
  ]);
};

const clipResizeHandle = (clipId: string, edge: "Left" | "Right"): Html => {
  const h = html<Message>();

  return h.div(
    [
      h.Class(`timeline-clip-resize-handle timeline-clip-resize-handle-${edge.toLowerCase()}`),
      h.AriaHidden(true),
      h.OnPointerDown((_pointerType, button) =>
        button === LEFT_MOUSE_BUTTON
          ? Option.some(ClickedClipResizeHandle({ clipId, edge }))
          : Option.none(),
      ),
    ],
    [],
  );
};

const NormalTimelineClip = (model: Model, index: number, clip: Clip, layoutX: number): Html => {
  const h = html<Message>();

  const isHolding = Option.exists(model.maybePendingClipPress, (press) => press.itemId === clip.id);

  const baseClasses =
    "relative rounded-md min-w-16 h-16 overflow-hidden cursor-grab active:cursor-grabbing shrink-0";
  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "ring-2 ring-blue-400 ring-inset"),
    M.orElse(() => ""),
  );
  const holdClasses = isHolding ? " scale-[0.98]" : "";

  const showResizeHandles =
    clip.selected === true &&
    !isDragModeActive(model.clipsDragAndDrop.dragState._tag) &&
    Option.isNone(model.maybeClipResize);

  return h.keyed("li")(
    clip.id,
    [
      h.Class(`timeline-clip-layout relative${clip.selected ? " timeline-clip-selected" : ""}`),
      h.Style(clipLayoutStyle(layoutX)),
    ],
    [
      h.button(
        [
          h.DataAttribute("draggable-id", clip.id),
          h.Role("option"),
          h.AriaRoleDescription("draggable"),
          h.Tabindex(0),
          h.OnPointerDown((_pointerType, button, screenX, screenY, _timeStamp, clientX, clientY) =>
            button === LEFT_MOUSE_BUTTON
              ? Option.some(
                  PressedClip({
                    itemId: clip.id,
                    containerId: TIMELINE_CLIPS_CONTAINER_ID,
                    index,
                    screenX,
                    screenY,
                    clientX,
                    clientY,
                  }),
                )
              : Option.none(),
          ),
          h.OnPointerUp(() =>
            Option.isSome(model.maybePendingClipPress)
              ? Option.some(ReleasedClip())
              : Option.none(),
          ),
          h.OnKeyDownPreventDefault((key) =>
            key === " " || key === "Enter"
              ? model.clipsDragAndDrop.dragState._tag === "Idle"
                ? Option.some(
                    GotClipsDragAndDropMessage({
                      message: Ui.DragAndDrop.ActivatedKeyboardDrag({
                        itemId: clip.id,
                        containerId: TIMELINE_CLIPS_CONTAINER_ID,
                        index,
                      }),
                    }),
                  )
                : Option.none()
              : Option.none(),
          ),
          h.Style({
            "touch-action": "none",
            "user-select": "none",
            "-webkit-user-select": "none",
            width: `${clip.duration * model.zoom}px`,
          }),
          h.Class(`${baseClasses} ${selectedClasses}${holdClasses}`),
          h.OnClick(clip.selected ? ClickedTimelineBackground() : ClickedClip({ id: clip.id })),
        ],
        [ClipPreviewImage(clip)],
      ),
      ...(showResizeHandles
        ? [clipResizeHandle(clip.id, "Left"), clipResizeHandle(clip.id, "Right")]
        : []),
    ],
  );
};

const DragTimelineClip = (model: Model, clip: Clip, layoutX: number, layoutIndex: number): Html => {
  const h = html<Message>();

  const isShaking = Option.exists(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    (draggedId) => draggedId !== clip.id,
  );
  const shakeClasses = isShaking ? " timeline-clip-shake" : "";

  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "ring-2 ring-blue-400 ring-inset"),
    M.orElse(() => ""),
  );

  return h.keyed("li")(
    clip.id,
    [h.Class("timeline-clip-layout"), h.Style(clipLayoutStyle(layoutX))],
    [
      h.button(
        [
          h.DataAttribute("draggable-id", clip.id),
          h.DataAttribute("sortable-id", clip.id),
          h.Role("option"),
          h.AriaRoleDescription("draggable"),
          h.Tabindex(-1),
          h.Style({
            width: DRAG_CLIP_WIDTH,
            "touch-action": "none",
            "user-select": "none",
            "-webkit-user-select": "none",
            ...(isShaking
              ? {
                  animationDelay: `-${layoutIndex * TIMELINE_CLIP_SHAKE_PHASE_STEP_MS}ms`,
                }
              : {}),
          }),
          h.Class(
            `relative rounded-md h-16 overflow-hidden shrink-0 ${selectedClasses}${shakeClasses}`,
          ),
        ],
        [ClipPreviewImage(clip)],
      ),
    ],
  );
};

export const dragTimelineTrackStyle = (
  model: Model,
  itemCount: number,
): Record<string, string> => ({
  transform: `translateX(${dragTimelineTrackPanX(model.timelinePanX, model.timelineDragScrollLeft)}px)`,
  minWidth: `${dragTrackContentWidthInViewport(itemCount)}px`,
});

const dropPlaceholder = (layoutX: number): Html => {
  const h = html<Message>();

  return h.keyed("li")(
    DROP_PLACEHOLDER_ID,
    [
      h.DataAttribute("drop-placeholder-id", DROP_PLACEHOLDER_ID),
      h.Class(
        "timeline-clip-layout rounded-md border-2 border-dashed border-blue-400/50 h-16 shrink-0",
      ),
      h.Style({ ...clipLayoutStyle(layoutX), width: DRAG_CLIP_WIDTH }),
      h.AriaHidden(true),
    ],
    [],
  );
};

type DragPreviewContext = { draggedId: string; sourceIndex: number };

const maybeDragPreviewContext = (model: Model): Option.Option<DragPreviewContext> =>
  pipe(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    Option.map((draggedId) => ({
      draggedId,
      sourceIndex: dragSourceIndex(model.clipsDragAndDrop.dragState),
    })),
    Option.orElse(() =>
      pipe(
        model.maybePendingClipPress,
        Option.map((press) => ({
          draggedId: press.itemId,
          sourceIndex: press.index,
        })),
      ),
    ),
  );

const dragTimelineClipElements = (model: Model): ReadonlyArray<Html> =>
  Option.match(maybeDragPreviewContext(model), {
    onNone: () => [],
    onSome: ({ draggedId, sourceIndex }) => {
      const visibleClips = model.clips.filter(({ id }) => id !== draggedId);

      const maybeTarget = Ui.DragAndDrop.maybeDropTarget(model.clipsDragAndDrop);
      const targetIndex = Option.match(maybeTarget, {
        onNone: () => Math.min(sourceIndex, visibleClips.length),
        onSome: ({ index }) => Math.min(index, visibleClips.length),
      });

      const layoutIndexById = dragTrackLayoutIndexes(
        visibleClips.map((clip) => clip.id),
        targetIndex,
      );

      return [
        ...visibleClips.map((clip) =>
          DragTimelineClip(
            model,
            clip,
            dragClipLayoutXInViewport(layoutIndexById.get(clip.id) ?? 0),
            layoutIndexById.get(clip.id) ?? 0,
          ),
        ),
        dropPlaceholder(
          dragClipLayoutXInViewport(
            layoutIndexById.get(DROP_PLACEHOLDER_ID) ?? visibleClips.length,
          ),
        ),
      ];
    },
  });

const NormalTimeline = (model: Model): Html => {
  const h = html<Message>();
  const layoutIndexById = new Map(model.clips.map((clip, index) => [clip.id, index] as const));

  return h.ul(
    [
      h.Class("timeline-clips-track relative h-16"),
      h.Style({ minWidth: `${normalTrackContentWidth(model.clips, model.zoom)}px` }),
    ],
    [...model.clips]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((clip) => {
        const index = layoutIndexById.get(clip.id) ?? 0;
        return NormalTimelineClip(
          model,
          index,
          clip,
          normalClipLayoutX(model.clips, index, model.zoom),
        );
      }),
  );
};

const DragTimeline = (model: Model): Html => {
  const h = html<Message>();
  const clipElements = dragTimelineClipElements(model);

  return h.div(
    [h.Class("relative")],
    [
      h.ul(
        [
          ...Ui.DragAndDrop.droppable<Message>(TIMELINE_CLIPS_CONTAINER_ID, "TimelineClips"),
          h.Class("timeline-clips-track relative h-16"),
          h.Style(dragTimelineTrackStyle(model, clipElements.length)),
        ],
        clipElements,
      ),
    ],
  );
};

export { NormalTimeline, DragTimeline, dragTimelineClipElements };
