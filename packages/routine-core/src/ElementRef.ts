import * as Schema from "effect/Schema";
import type { Diagnostic } from "./Diagnostic.ts";
import { diagnostic } from "./Diagnostic.ts";

export const ElementRef = Schema.Struct({
  group: Schema.String,
  number: Schema.String,
  variant: Schema.optional(Schema.String),
  copId: Schema.String,
});

export type ElementRef = Schema.Schema.Type<typeof ElementRef>;

export const buildCopId = (ref: Pick<ElementRef, "group" | "number" | "variant">): string =>
  ref.number === "?"
    ? `${ref.group}.?`
    : ref.variant
      ? `${ref.group}.${ref.number}${ref.variant}`
      : `${ref.group}.${ref.number}`;

export const validateCopId = (ref: ElementRef): Diagnostic | null => {
  const expected = buildCopId(ref);
  if (ref.copId !== expected) {
    return diagnostic(
      "COP_ID_MISMATCH",
      "error",
      `copId "${ref.copId}" does not match expected "${expected}"`,
    );
  }
  return null;
};

export const makeElementRef = (group: string, number: string, variant?: string): ElementRef => {
  const ref = { group, number, ...(variant !== undefined ? { variant } : {}) };
  return { ...ref, copId: buildCopId(ref) };
};
