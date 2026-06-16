import { Match, Option } from "effect";
import * as Schema from "effect/Schema";
import { Command } from "foldkit";
import { m } from "foldkit/message";
import { evo } from "foldkit/struct";

// MODEL

const TimelinePanSession = Schema.Struct({
  anchorClientX: Schema.Number,
  lastClientX: Schema.Number,
  lastTimestamp: Schema.Number,
  velocityPxPerMs: Schema.Number,
});

export const Model = Schema.Struct({
  pan: Schema.Number,
  maybeTimelinePan: Schema.Option(TimelinePanSession),
});
export type Model = typeof Model.Type;

// MESSAGES
export const StartedTimelinePan = m("StartedTimelinePan", {
  clientX: Schema.Number,
  timestamp: Schema.Number,
});
export const MovedTimelinePan = m("MovedTimelinePan", {
  clientX: Schema.Number,
  timestamp: Schema.Number,
});
export const EndedTimelinePan = m("EndedTimelinePan");
export const Message = Schema.Union([StartedTimelinePan, MovedTimelinePan, EndedTimelinePan]);
export type Message = typeof Message.Type;

// INIT

export const init = (overrides: Partial<Model> = {}): Model => {
  return {
    pan: 0,
    maybeTimelinePan: Option.none(),
    ...overrides,
  };
};

// UPDATE

type UpdateReturn = readonly [Model, ReadonlyArray<Command.Command<Message>>];
const withUpdateReturn = Match.withReturnType<UpdateReturn>();

export const update = (model: Model, message: Message): UpdateReturn => {
  return Match.value(message).pipe(
    withUpdateReturn,
    Match.tagsExhaustive({
      StartedTimelinePan: ({ clientX, timestamp }) => [
        evo(model, {
          maybeTimelinePan: () =>
            Option.some({
              anchorClientX: clientX,
              anchorScrollLeft: model.pan,
              lastClientX: clientX,
              lastTimestamp: timestamp,
              velocityPxPerMs: 0,
            }),
        }),
        [],
      ],
      MovedTimelinePan: () => [model, []],
      EndedTimelinePan: () => [model, []],
    }),
  );
};
