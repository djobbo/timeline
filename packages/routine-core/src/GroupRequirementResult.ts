import * as Schema from "effect/Schema";
import { ResolvedElement } from "./ResolvedElement.ts";

export const GroupRequirementAward = Schema.Struct({
  elementGroup: Schema.String,
  element: ResolvedElement,
  points: Schema.Number,
});

export type GroupRequirementAward = Schema.Schema.Type<typeof GroupRequirementAward>;

export const GroupRequirementResult = Schema.Struct({
  awards: Schema.Array(GroupRequirementAward),
  total: Schema.Number,
  missingGroups: Schema.Array(Schema.String),
});

export type GroupRequirementResult = Schema.Schema.Type<typeof GroupRequirementResult>;

export const emptyGroupRequirements = (): GroupRequirementResult => ({
  awards: [],
  total: 0,
  missingGroups: [],
});
