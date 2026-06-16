import { Effect, Option, Schema as S, Stream } from "effect";
import { Subscription } from "foldkit";

import { EndedTimelinePan, MovedTimelinePan, type Message } from "./main.ts";
import type { Model } from "./main.ts";

export const timelinePanSubscription = Subscription.make<Model, Message>()((entry) => ({
  panPointer: entry(
    { isPanning: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isPanning: Option.isSome(model.maybeTimelinePan),
      }),
      dependenciesToStream: ({ isPanning }) =>
        Stream.merge(
          Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
            Stream.map((event) =>
              MovedTimelinePan({ clientX: event.clientX, timestamp: event.timeStamp }),
            ),
          ),
          Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
            Stream.map(() => EndedTimelinePan()),
          ),
        ).pipe(Stream.when(Effect.sync(() => isPanning))),
    },
  ),
}));
