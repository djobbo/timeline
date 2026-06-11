import { Effect, Option, Schedule, Schema as S, Stream } from "effect";
import { Subscription, Ui } from "foldkit";

import { PAN_INERTIA_FRAME_MS } from "./constant.ts";
import {
  CancelledClipResize,
  EndedClipResize,
  EndedTimelinePan,
  GotClipsDragAndDropMessage,
  MovedClipResize,
  MovedDuringClipPress,
  MovedTimelinePan,
  TickTimelinePanInertia,
  type Message,
} from "./message.ts";
import type { Model } from "./model.ts";

const clipsDragAndDropSubscriptions = Subscription.lift({
  dragPointer: Ui.DragAndDrop.subscriptions.documentPointer,
  dragEscape: Ui.DragAndDrop.subscriptions.documentEscape,
  dragKeyboard: Ui.DragAndDrop.subscriptions.documentKeyboard,
  autoScroll: Ui.DragAndDrop.subscriptions.autoScroll,
})<Model, Message>({
  toChildModel: (model) => model.clipsDragAndDrop,
  toParentMessage: (message) => GotClipsDragAndDropMessage({ message }),
});

const clipResizeSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  resizePointer: entry(
    { isResizing: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isResizing: Option.isSome(model.maybeClipResize),
      }),
      dependenciesToStream: ({ isResizing }) =>
        Stream.when(
          Stream.merge(
            Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
              Stream.map((event) => MovedClipResize({ clientX: event.clientX })),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
              Stream.map(() => EndedClipResize()),
            ),
          ),
          Effect.sync(() => isResizing),
        ),
    },
  ),
  resizeEscape: entry(
    { isResizing: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isResizing: Option.isSome(model.maybeClipResize),
      }),
      dependenciesToStream: ({ isResizing }) =>
        Stream.when(
          Stream.fromEventListener<KeyboardEvent>(document, "keydown").pipe(
            Stream.filter((event) => event.key === "Escape"),
            Stream.map(() => CancelledClipResize()),
          ),
          Effect.sync(() => isResizing),
        ),
    },
  ),
}));

const clipPressSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  clipPressPointer: entry(
    { isPending: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isPending: Option.isSome(model.maybePendingClipPress),
      }),
      dependenciesToStream: ({ isPending }) =>
        Stream.when(
          Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
            Stream.map((event) =>
              MovedDuringClipPress({
                clientX: event.clientX,
                clientY: event.clientY,
                timestamp: event.timeStamp,
              }),
            ),
          ),
          Effect.sync(() => isPending),
        ),
    },
  ),
}));

const timelinePanSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  panPointer: entry(
    { isPanning: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isPanning: Option.isSome(model.maybeTimelinePan),
      }),
      dependenciesToStream: ({ isPanning }) =>
        Stream.when(
          Stream.merge(
            Stream.fromEventListener<PointerEvent>(document, "pointermove").pipe(
              Stream.map((event) =>
                MovedTimelinePan({ clientX: event.clientX, timestamp: event.timeStamp }),
              ),
            ),
            Stream.fromEventListener<PointerEvent>(document, "pointerup").pipe(
              Stream.map(() => EndedTimelinePan()),
            ),
          ),
          Effect.sync(() => isPanning),
        ),
    },
  ),
}));

const timelinePanInertiaSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  panInertia: entry(
    { hasInertia: S.Boolean },
    {
      modelToDependencies: (model) => ({
        hasInertia: model.timelinePanInertiaVelocity !== 0,
      }),
      dependenciesToStream: ({ hasInertia }) =>
        Stream.when(
          Stream.fromSchedule(Schedule.spaced(`${PAN_INERTIA_FRAME_MS} millis`)).pipe(
            Stream.map(() => TickTimelinePanInertia()),
          ),
          Effect.sync(() => hasInertia),
        ),
    },
  ),
}));

export const subscriptions = Subscription.aggregate<Model, Message>()(
  clipsDragAndDropSubscriptions,
  clipResizeSubscriptions,
  clipPressSubscriptions,
  timelinePanSubscriptions,
  timelinePanInertiaSubscriptions,
);
