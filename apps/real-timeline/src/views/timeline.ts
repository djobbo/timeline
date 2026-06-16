import { html } from "foldkit/html";
import { StartedTimelineDrag, type Clip, type Message, type Model } from "../main.ts";
import { Match, Option } from "effect";
import { v4 as uuidv4 } from "uuid";

const TIMELINE_CLIP_ID_PREFIX = "timeline-clip-id-";
export const getTimelineClipId = (clipId: string) => TIMELINE_CLIP_ID_PREFIX + clipId;

export const REORDER_TIMELINE_CLIP_WIDTH = 64;

const onPointerDown =
  (clipId?: string) => (_pointerType: string, button: number, screenX: number, timeStamp: number) =>
    button === LEFT_MOUSE_BUTTON
      ? Option.some(StartedTimelineDrag({ id: uuidv4(), x: screenX, timestamp: timeStamp, clipId }))
      : Option.none();

const EditorTimelineClip = (clip: Clip, startTime: number) => {
  const h = html<Message>();

  return h.div(
    [
      h.Class("absolute h-full px-1 pointer-events-auto"),
      h.Style({ width: `${clip.duration}px`, left: `${startTime}px` }),
    ],
    [
      h.div(
        [
          h.Id(getTimelineClipId(clip.id)),
          h.Class("h-full bg-gray-600 rounded-md flex items-center justify-center overflow-hidden"),
          h.OnPointerDown(onPointerDown(clip.id)),
        ],
        [
          h.img([
            h.Src(clip.previewImage.url),
            h.Alt(clip.id),
            h.Class("w-full h-full object-cover pointer-events-none"),
          ]),
        ],
      ),
    ],
  );
};

const LEFT_MOUSE_BUTTON = 0;

const EditorTimeline = (model: Model) => {
  const h = html<Message>();

  let startTime = 0;

  const offsetX = Option.match(model.maybeDragSession, {
    onNone: () => model.editorPanX,
    onSome: (dragSession) =>
      Match.value(dragSession.mode).pipe(
        Match.tags({
          TIMELINE_PAN: ({ startX }) => startX + dragSession.x - dragSession.startX,
        }),
        Match.orElse(() => model.editorPanX),
      ),
  });

  return h.div(
    [
      h.Class("absolute inset-0 pointer-events-none"),
      h.Style({ transform: `translateX(${offsetX}px)` }),
    ],
    model.clips.map((clip) => {
      const result = EditorTimelineClip(clip, startTime);
      startTime += clip.duration;
      return result;
    }),
  );
};

const ClipReorderTimelineClip = (clip: Clip) => {
  const h = html<Message>();

  return h.div(
    [h.Class("px-1"), h.Style({ width: `${REORDER_TIMELINE_CLIP_WIDTH}px` })],
    [
      h.div(
        [
          h.Class(
            "h-full bg-gray-600 rounded-md flex items-center justify-center overflow-hidden pointer-events-none",
          ),
        ],
        [
          h.img([
            h.Src(clip.previewImage.url),
            h.Alt(clip.id),
            h.Class("w-full h-full object-cover"),
          ]),
        ],
      ),
    ],
  );
};

const ClipsReorderTimeline = (model: Model) => {
  const h = html<Message>();

  if (Option.isNone(model.maybeDragSession)) return null;

  const dragSession = model.maybeDragSession.value;

  const offsetX = Match.value(dragSession.mode).pipe(
    Match.tags({
      CLIPS_DRAG_AND_DROP: ({ startX }) => startX,
    }),
    Match.orElseAbsurd,
  );

  return h.div(
    [
      h.Class("absolute inset-0 pointer-events-none flex"),
      h.Style({ transform: `translateX(${offsetX}px)` }),
    ],
    model.clips.map((clip) => {
      return ClipReorderTimelineClip(clip);
    }),
  );
};

export const Timeline = (model: Model) => {
  const h = html<Message>();

  const TimelineContent = Option.match(model.maybeDragSession, {
    onNone: () => EditorTimeline(model),
    onSome: (dragSession) =>
      Match.value(dragSession.mode).pipe(
        Match.tags({
          CLIPS_DRAG_AND_DROP: () => ClipsReorderTimeline(model),
        }),
        Match.orElse(() => EditorTimeline(model)),
      ),
  });

  return h.div(
    [h.Class("relative h-16 bg-gray-700")],
    [h.div([h.Class("absolute inset-0"), h.OnPointerDown(onPointerDown())], []), TimelineContent],
  );
};
