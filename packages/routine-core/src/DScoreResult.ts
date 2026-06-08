import * as Schema from "effect/Schema";
import { CountedElement } from "./CountingResult.ts";
import { GroupRequirementResult } from "./GroupRequirementResult.ts";
import { ConnectionBonusResult } from "./ConnectionBonusResult.ts";

export const DScoreResult = Schema.Struct({
  elementValues: Schema.Array(CountedElement),
  elementValueTotal: Schema.Number,
  groupRequirements: GroupRequirementResult,
  connectionBonus: ConnectionBonusResult,
  total: Schema.Number,
  countingIndices: Schema.Array(Schema.Number),
  nonCountingIndices: Schema.Array(Schema.Number),
});

export type DScoreResult = Schema.Schema.Type<typeof DScoreResult>;

export const VaultDScoreResult = Schema.Struct({
  vaultValues: Schema.Array(
    Schema.Struct({
      vaultId: Schema.String,
      name: Schema.String,
      value: Schema.Number,
    }),
  ),
  total: Schema.Number,
});

export type VaultDScoreResult = Schema.Schema.Type<typeof VaultDScoreResult>;
