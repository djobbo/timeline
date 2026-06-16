import { Effect, Match } from "effect";
import * as Schema from "effect/Schema";
import { Command, Runtime, Subscription } from "foldkit";
import { html } from "foldkit/html";
import { m } from "foldkit/message";
import { REORDER_TIMELINE_CLIP_WIDTH, Timeline } from "./views/timeline.ts";
import { evo } from "foldkit/struct";
import { Option, Stream } from "effect";
import { afterPaint } from "foldkit/render";

export const Clip = Schema.Struct({
  id: Schema.String,
  duration: Schema.Number,
  previewImage: Schema.Struct({
    url: Schema.String,
  }),
});
export type Clip = typeof Clip.Type;

// MODEL

const DragSessionMode = Schema.TaggedUnion({
  IDLE: {},
  CLIPS_DRAG_AND_DROP: {
    startX: Schema.Number,
  },
  TIMELINE_PAN: {
    startX: Schema.Number,
  },
});

export const Model = Schema.Struct({
  clips: Schema.Array(Clip),
  editorPanX: Schema.Number,
  maybeDragSession: Schema.Option(
    Schema.Struct({
      id: Schema.String,
      mode: DragSessionMode,
      startX: Schema.Number,
      startTimestamp: Schema.Number,
      x: Schema.Number,
      timestamp: Schema.Number,
      maybeClipId: Schema.Option(Schema.String),
    }),
  ),
});
export type Model = typeof Model.Type;

// MESSAGES

export const StartedTimelineDrag = m("StartedTimelineDrag", {
  id: Schema.String,
  x: Schema.Number,
  timestamp: Schema.Number,
  clipId: Schema.optional(Schema.String),
});
export const MovedTimelineDrag = m("MovedTimelineDrag", {
  x: Schema.Number,
  timestamp: Schema.Number,
});
export const EndedTimelineDrag = m("EndedTimelineDrag");
export const MaybeStartedClipsDragAndDrop = m("MaybeStartedClipsDragAndDrop", {
  id: Schema.String,
});
export const Message = Schema.Union([
  StartedTimelineDrag,
  MovedTimelineDrag,
  EndedTimelineDrag,
  MaybeStartedClipsDragAndDrop,
]);
export type Message = typeof Message.Type;

// COMMANDS

const TIMELINE_DRAG_HOLD_MS = 500;
const TIMELINE_PAN_THRESHOLD_PX = 20;

const StartTimelineDrag = Command.define(
  "StartTimelineDrag",
  { id: Schema.String },
  MaybeStartedClipsDragAndDrop,
)(
  Effect.fn(function* ({ id }) {
    yield* Effect.sleep(TIMELINE_DRAG_HOLD_MS);
    yield* afterPaint;
    return MaybeStartedClipsDragAndDrop({ id });
  }),
);

// INIT

export const init: Runtime.ProgramInit<Model, Message> = () => {
  return [
    {
      maybeDragSession: Option.none(),
      editorPanX: 0,
      clips: [
        {
          id: "1",
          duration: 100,
          previewImage: {
            url: "https://picsum.photos/seed/1/400/400",
          },
        },
        {
          id: "2",
          duration: 300,
          previewImage: {
            url: "https://picsum.photos/seed/2/400/400",
          },
        },
        {
          id: "3",
          duration: 200,
          previewImage: {
            url: "https://picsum.photos/seed/3/400/400",
          },
        },
      ],
    },
    [],
  ];
};

// UPDATE

type UpdateReturn = readonly [Model, ReadonlyArray<Command.Command<Message>>];
const withUpdateReturn = Match.withReturnType<UpdateReturn>();

export const update = (model: Model, message: Message): UpdateReturn => {
  return Match.value(message).pipe(
    withUpdateReturn,
    Match.tagsExhaustive({
      StartedTimelineDrag: ({ id, x, timestamp, clipId }) => {
        return [
          evo(model, {
            maybeDragSession: () =>
              Option.some({
                id,
                mode: DragSessionMode.make({ _tag: "IDLE" }),
                startX: x,
                startTimestamp: timestamp,
                x,
                timestamp,
                maybeClipId: Option.fromNullishOr(clipId),
              }),
          }),
          [StartTimelineDrag({ id })],
        ];
      },
      MovedTimelineDrag: ({ x, timestamp }) => {
        return [
          evo(model, {
            maybeDragSession: (current) =>
              Option.match(current, {
                onNone: () => Option.none(),
                onSome: (current) => {
                  if (
                    current.mode._tag === "IDLE" &&
                    Math.abs(x - current.startX) > TIMELINE_PAN_THRESHOLD_PX
                  ) {
                    return Option.some({
                      ...current,
                      mode: DragSessionMode.make({
                        _tag: "TIMELINE_PAN",
                        startX: model.editorPanX,
                      }),
                      x,
                      timestamp,
                    });
                  }

                  return Option.some({
                    ...current,
                    x,
                    timestamp,
                  });
                },
              }),
          }),
          [],
        ];
      },
      EndedTimelineDrag: () => [
        evo(model, {
          maybeDragSession: () => Option.none(),
          editorPanX: (current) =>
            Option.match(model.maybeDragSession, {
              onNone: () => current,
              onSome: (dragSession) => current + dragSession.x - dragSession.startX,
            }),
        }),
        [],
      ],
      MaybeStartedClipsDragAndDrop: ({ id }) => [
        evo(model, {
          maybeDragSession: (dragSession) =>
            Option.match(dragSession, {
              onNone: () => Option.none(),
              onSome: (dragSession) => {
                if (dragSession.mode._tag !== "IDLE" || dragSession.id !== id) {
                  return Option.some(dragSession);
                }

                const clipIndex = model.clips.findIndex(
                  (clip) => clip.id === dragSession.maybeClipId.valueOrUndefined,
                );
                if (clipIndex === -1) {
                  return Option.some(dragSession);
                }

                const startX =
                  dragSession.startX -
                  REORDER_TIMELINE_CLIP_WIDTH / 2 -
                  clipIndex * REORDER_TIMELINE_CLIP_WIDTH;

                return Option.some({
                  ...dragSession,
                  mode: DragSessionMode.make({
                    _tag: "CLIPS_DRAG_AND_DROP",
                    startX,
                  }),
                });
              },
            }),
        }),
        [],
      ],
    }),
  );
};

// VIEW

export const view = (model: Model) => {
  const h = html<Message>();

  return {
    title: "Real Timeline",
    body: h.div(
      [],
      [
        h.h1(
          [],
          [
            Option.match(model.maybeDragSession, {
              onNone: () => "No drag session",
              onSome: (dragSession) => dragSession.mode._tag,
            }),
          ],
        ),
        Timeline(model),
      ],
    ),
  };
};

const pointerMoveSubscription = Subscription.make<Model, Message>()((entry) => ({
  pointerMove: entry(
    {
      enabled: Schema.Boolean,
    },
    {
      modelToDependencies: (model) => ({
        enabled: Option.isSome(model.maybeDragSession),
      }),
      dependenciesToStream: ({ enabled }) =>
        Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
          Stream.map((event) => MovedTimelineDrag({ x: event.x, timestamp: event.timeStamp })),
          Stream.when(Effect.sync(() => enabled)),
        ),
    },
  ),
}));

const pointerUpSubscription = Subscription.make<Model, Message>()((entry) => ({
  pointerUp: entry(
    { enabled: Schema.Boolean },
    {
      modelToDependencies: (model) => ({ enabled: Option.isSome(model.maybeDragSession) }),
      dependenciesToStream: ({ enabled }) =>
        Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
          Stream.map(() => EndedTimelineDrag()),
          Stream.when(Effect.sync(() => enabled)),
        ),
    },
  ),
}));

export const subscriptions = Subscription.aggregate<Model, Message>()(
  pointerMoveSubscription,
  pointerUpSubscription,
);
