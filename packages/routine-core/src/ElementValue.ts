import * as Schema from "effect/Schema";

export const ElementValue = Schema.Literals(["A", "B", "C", "D", "E", "F", "G", "H"] as const);

export type ElementValue = Schema.Schema.Type<typeof ElementValue>;

export const VALUE_POINTS: Record<ElementValue, number> = {
  A: 0.1,
  B: 0.2,
  C: 0.3,
  D: 0.4,
  E: 0.5,
  F: 0.6,
  G: 0.7,
  H: 0.8,
};

export const isDPlus = (value: ElementValue): boolean =>
  value === "D" || value === "E" || value === "F" || value === "G" || value === "H";
