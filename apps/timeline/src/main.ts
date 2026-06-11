import { Command, Runtime, Subscription, Ui } from "foldkit";
import { Match as M, Schema as S } from "effect";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";
import { html, type Html } from "foldkit/html";
import { v4 as uuidv4 } from "uuid";
import { Option } from "effect";

const Clip = S.Struct({
  id: S.String,
  duration: S.Number,
  selected: S.optionalKey(S.Boolean),
  hovered: S.optionalKey(S.Boolean),
});
export type Clip = typeof Clip.Type;

export const Model = S.Struct({
  time: S.Number,
  zoom: S.Number,
  clips: S.Array(Clip),
  clipsDragAndDrop: Ui.DragAndDrop.Model,
});
export type Model = typeof Model.Type;

const SetTime = m("SetTime", { time: S.Number });
const AddClip = m("AddClip", { id: S.String, duration: S.Number });
const RemoveClip = m("RemoveClip", { id: S.String });
const SelectClip = m("SelectClip", { id: S.String });
const DeselectAllClips = m("DeselectAllClips");
const DragAndDropClip = m("DragAndDropClip", {
  message: Ui.DragAndDrop.Message,
});
const Message = S.Union([
  SetTime,
  AddClip,
  RemoveClip,
  SelectClip,
  DeselectAllClips,
  DragAndDropClip,
]);
export type Message = typeof Message.Type;

export const update = (
  model: Model,
  message: Message,
): readonly [Model, ReadonlyArray<Command.Command<Message>>] =>
  M.value(message).pipe(
    M.withReturnType<readonly [Model, ReadonlyArray<Command.Command<Message>>]>(),
    M.tagsExhaustive({
      SetTime: ({ time }) => [evo(model, { time: () => time }), []],
      AddClip: ({ id, duration }) => [
        evo(model, {
          clips: (clips) => [...clips, { id, duration, selected: false, hovered: false }],
        }),
        [],
      ],
      RemoveClip: ({ id }) => [
        evo(model, { clips: (clips) => clips.filter((clip) => clip.id !== id) }),
        [],
      ],
      SelectClip: ({ id }) => [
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
      ],
      DeselectAllClips: () => [
        evo(model, {
          clips: (clips) =>
            clips.map((clip) => (clip.selected ? { ...clip, selected: false } : clip)),
        }),
        [],
      ],
      DragAndDropClip: ({ message: dragMessage }) => {
        const [nextDragAndDrop, dragCommands, maybeOutMessage] = Ui.DragAndDrop.update(
          model.clipsDragAndDrop,
          dragMessage,
        );

        const mappedCommands = Command.mapMessages(dragCommands, (message) =>
          DragAndDropClip({ message }),
        );

        return Option.match(maybeOutMessage, {
          onNone: () => [evo(model, { clipsDragAndDrop: () => nextDragAndDrop }), mappedCommands],
          onSome: (outMessage) =>
            M.value(outMessage).pipe(
              M.withReturnType<readonly [Model, ReadonlyArray<Command.Command<Message>>]>(),
              M.tagsExhaustive({
                Reordered: ({ itemId, fromIndex, toIndex }) => [
                  evo(model, {
                    clips: (clips) => {
                      const clip = clips.find((clip) => clip.id === itemId);
                      if (!clip) {
                        return clips;
                      }
                      const newClips = [...clips];
                      newClips.splice(fromIndex, 1);
                      newClips.splice(toIndex, 0, clip);
                      return newClips;
                    },
                    clipsDragAndDrop: () => nextDragAndDrop,
                  }),
                  mappedCommands,
                ],
                Cancelled: () => [
                  evo(model, { clipsDragAndDrop: () => nextDragAndDrop }),
                  mappedCommands,
                ],
              }),
            ),
        });
      },
    }),
  );

const clipsragAndDropSubscriptions = Subscription.lift({
  dragPointer: Ui.DragAndDrop.subscriptions.documentPointer,
  dragEscape: Ui.DragAndDrop.subscriptions.documentEscape,
  dragKeyboard: Ui.DragAndDrop.subscriptions.documentKeyboard,
  autoScroll: Ui.DragAndDrop.subscriptions.autoScroll,
})<Model, Message>({
  toChildModel: (model) => model.clipsDragAndDrop,
  toParentMessage: (message) => DragAndDropClip({ message }),
});

const subscriptions = Subscription.aggregate<Model, Message>()(clipsragAndDropSubscriptions);

const init: Runtime.ProgramInit<Model, Message> = () => [
  {
    time: 0,
    zoom: 1,
    clips: [
      {
        id: "1",
        duration: 250,
      },
      {
        id: "2",
        duration: 200,
      },
    ],
    clipsDragAndDrop: Ui.DragAndDrop.init({ id: "clips-drag-and-drop" }),
  },
  [],
];

const TimelineClip = (model: Model, index: number, clip: Clip): Html => {
  const h = html<Message>();

  const baseClasses = "rounded-md p-2 min-w-16 h-16 overflow-hidden";
  const selectedClasses = M.value(clip.selected).pipe(
    M.when(true, () => "bg-blue-500"),
    M.orElse(() => "bg-gray-700"),
  );

  return h.button(
    [
      ...Ui.DragAndDrop.draggable({
        model: model.clipsDragAndDrop,
        toParentMessage: (message) => DragAndDropClip({ message }),
        itemId: clip.id,
        containerId: "timeline-clips",
        index,
      }),
      h.Class(`${baseClasses} ${selectedClasses}`),
      h.Style({ width: `${clip.duration * model.zoom}px` }),
      h.OnClick(clip.selected ? DeselectAllClips() : SelectClip({ id: clip.id })),
    ],
    [
      `#${clip.id}`,
      M.value(clip.selected).pipe(
        M.when(true, () => "Selected"),
        M.orElse(() => ""),
      ),
    ],
  );
};

const TimelineClips = (model: Model): Html => {
  const h = html<Message>();

  return h.ul(
    [
      ...Ui.DragAndDrop.droppable<Message>("timeline-clips", "TimelineClips"),
      h.Class("flex gap-1 h-16 px-4"),
    ],
    model.clips.map((clip, index) => TimelineClip(model, index, clip)),
  );
};

const Timeline = (model: Model): Html => {
  const h = html<Message>();
  return h.div([h.Class("w-full overflow-x-auto bg-gray-800 min-h-16")], [TimelineClips(model)]);
};

const view = (model: Model) => {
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
            h.button(
              [h.Class("timeline-add-clip"), h.OnClick(AddClip({ id: uuidv4(), duration: 150 }))],
              ["Add Clip"],
            ),
          ],
        ),
        h.div([h.Class("timeline-time")], [model.time.toString()]),
        Timeline(model),
      ],
    ),
  };
};

const program = Runtime.makeProgram({
  Model,
  init,
  update,
  view,
  container: document.getElementById("root"),
  devTools: {
    Message,
  },
  subscriptions,
});

Runtime.run(program);
