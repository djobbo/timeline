import * as Schema from "effect/Schema";
import { ElementValue } from "./ElementValue.ts";
import { ElementRestriction } from "./ResolvedElement.ts";

export const CopElement = Schema.Struct({
  copId: Schema.String,
  group: Schema.String,
  number: Schema.String,
  variant: Schema.optional(Schema.String),
  name: Schema.String,
  value: ElementValue,
  elementGroup: Schema.String,
  tags: Schema.Array(Schema.String),
  restrictions: Schema.Array(ElementRestriction),
});

export type CopElement = Schema.Schema.Type<typeof CopElement>;

export const CvForbiddenPair = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  reason: Schema.String,
});

export type CvForbiddenPair = Schema.Schema.Type<typeof CvForbiddenPair>;

export const CopDataFile = Schema.Struct({
  apparatus: Schema.String,
  cycle: Schema.String,
  elements: Schema.Array(CopElement),
  cvForbiddenPairs: Schema.optional(Schema.Array(CvForbiddenPair)),
});

export type CopDataFile = Schema.Schema.Type<typeof CopDataFile>;

export const VaultEntry = Schema.Struct({
  vaultId: Schema.String,
  name: Schema.String,
  value: Schema.Number,
  restrictions: Schema.Array(ElementRestriction),
});

export type VaultEntry = Schema.Schema.Type<typeof VaultEntry>;

export const VaultDataFile = Schema.Struct({
  apparatus: Schema.Literal("VT"),
  cycle: Schema.String,
  vaults: Schema.Array(VaultEntry),
});

export type VaultDataFile = Schema.Schema.Type<typeof VaultDataFile>;

export const validateCopData = (data: CopDataFile): string[] => {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const el of data.elements) {
    if (seen.has(el.copId)) {
      errors.push(`Duplicate copId: ${el.copId}`);
    }
    seen.add(el.copId);
  }
  return errors;
};

export const validateVaultData = (data: VaultDataFile): string[] => {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const vault of data.vaults) {
    if (seen.has(vault.vaultId)) {
      errors.push(`Duplicate vaultId: ${vault.vaultId}`);
    }
    seen.add(vault.vaultId);
  }
  return errors;
};
