import { Effect, Option, Queue, Schedule, Schema as S, Stream } from "effect";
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
  TickDragEdgeAutoScroll,
  TickTimelinePanInertia,
  type Message,
} from "./message.ts";
import type { Model } from "./model.ts";

const clipsDragAndDropSubscriptions = Subscription.lift({
  dragPointer: Ui.DragAndDrop.subscriptions.documentPointer,
  dragEscape: Ui.DragAndDrop.subscriptions.documentEscape,
  dragKeyboard: Ui.DragAndDrop.subscriptions.documentKeyboard,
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

const dragEdgeAutoScrollSubscriptions = Subscription.make<Model, Message>()((entry) => ({
  dragEdgeAutoScroll: entry(
    { isDragging: S.Boolean },
    {
      modelToDependencies: (model) => ({
        isDragging: model.clipsDragAndDrop.dragState._tag === "Dragging",
      }),
      dependenciesToStream: ({ isDragging }: { isDragging: boolean }) =>
        Stream.when(
          Stream.callback<Message>((queue) =>
            Effect.acquireRelease(
              Effect.sync(() => {
                const ref = { id: 0 };
                const step = () => {
                  Queue.offerUnsafe(queue, TickDragEdgeAutoScroll());
                  ref.id = requestAnimationFrame(step);
                };
                ref.id = requestAnimationFrame(step);
                return ref;
              }),
              (ref) => Effect.sync(() => cancelAnimationFrame(ref.id)),
            ).pipe(Effect.flatMap(() => Effect.never)),
          ),
          Effect.sync(() => isDragging),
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
  dragEdgeAutoScrollSubscriptions,
  timelinePanSubscriptions,
  timelinePanInertiaSubscriptions,
);
