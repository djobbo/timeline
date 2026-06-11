import { Array, Option, pipe } from "effect";
import { Ui } from "foldkit";
import { html, type Html } from "foldkit/html";

import { DRAG_CLIP_WIDTH } from "../constant.ts";
import type { Clip } from "../domain/clip.ts";
import { ghostPositionStyle } from "../domain/timelineLayout.ts";
import { rootFontSizePx } from "../dom/measure.ts";
import type { Message } from "../message.ts";
import type { Model } from "../model.ts";

const ghostPositionStyleInViewport = (clientX: number, anchorTop: number): Record<string, string> =>
  ghostPositionStyle(clientX, anchorTop, rootFontSizePx());

const findDraggedClip = (model: Model, draggedId: string): Option.Option<Clip> =>
  pipe(
    model.clips,
    Array.findFirst(({ id }) => id === draggedId),
  );

export const ghostStyle = (model: Model): Option.Option<Record<string, string>> => {
  const { dragState } = model.clipsDragAndDrop;

  if (dragState._tag === "Dragging") {
    return Option.map(model.maybeDragGhostAnchor, ({ anchorTop }) =>
      ghostPositionStyleInViewport(dragState.current.clientX, anchorTop),
    );
  }

  if (dragState._tag === "Pending") {
    return Option.map(model.maybeDragGhostAnchor, ({ anchorTop, anchorClientX }) =>
      ghostPositionStyleInViewport(anchorClientX, anchorTop),
    );
  }

  return Option.none();
};

const ClipPreviewImage = (clip: Clip): Html => {
  const h = html<Message>();

  return h.img([
    h.Class("timeline-clip-preview"),
    h.Src(clip.previewImage.url),
    h.Alt(`Clip ${clip.id}`),
    h.Draggable(false),
  ]);
};

export const GhostClip = (model: Model): Html => {
  const h = html<Message>();

  const ghostPreview = pipe(
    Ui.DragAndDrop.maybeDraggedItemId(model.clipsDragAndDrop),
    Option.flatMap((draggedId) => findDraggedClip(model, draggedId)),
    Option.match({
      onNone: () => ["Ghost Clip"] as const,
      onSome: (clip) => [ClipPreviewImage(clip)] as const,
    }),
  );

  return h.div(
    [
      h.Class(
        "timeline-drag-ghost relative rounded-md h-16 overflow-hidden bg-gray-700 shadow-lg shrink-0",
      ),
      h.Style({
        ...Option.match(ghostStyle(model), {
          onSome: (style) => style,
          onNone: () => ({}),
        }),
        width: DRAG_CLIP_WIDTH,
      }),
      h.AriaHidden(true),
    ],
    [...ghostPreview],
  );
};
