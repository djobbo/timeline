import * as Schema from "effect/Schema";
import type { SourceSpan } from "./SourceSpan.ts";
import { SourceSpan as SourceSpanSchema } from "./SourceSpan.ts";
import type { ElementRef } from "./ElementRef.ts";
import { ElementRef as ElementRefSchema } from "./ElementRef.ts";

export const Corner = Schema.Literals(["NW", "NE", "SW", "SE"] as const);
export type Corner = Schema.Schema.Type<typeof Corner>;

export const ElementNode = Schema.TaggedStruct("Element", {
  ref: ElementRefSchema,
  span: Schema.optional(SourceSpanSchema),
});

export type ElementNode = Schema.Schema.Type<typeof ElementNode>;

export const ConnectionNode = Schema.TaggedStruct("Connection", {
  elements: Schema.Array(ElementNode),
  span: Schema.optional(SourceSpanSchema),
});

export type ConnectionNode = Schema.Schema.Type<typeof ConnectionNode>;

export const LineSegmentNode = Schema.TaggedStruct("LineSegment", {
  from: Schema.optional(Corner),
  to: Corner,
  fromImplicit: Schema.optional(Schema.Literal(true)),
  elements: Schema.Array(Schema.Union([ElementNode, ConnectionNode])),
  span: Schema.optional(SourceSpanSchema),
});

export type LineSegmentNode = Schema.Schema.Type<typeof LineSegmentNode>;

export const RoutineNode = Schema.Union([ElementNode, ConnectionNode, LineSegmentNode]);

export type RoutineNode = Schema.Schema.Type<typeof RoutineNode>;

export const Routine = Schema.TaggedStruct("Sequence", {
  nodes: Schema.Array(Schema.Union([ElementNode, ConnectionNode, LineSegmentNode])),
});

export type Routine = Schema.Schema.Type<typeof Routine>;

export const makeElement = (ref: ElementRef, span?: SourceSpan): ElementNode => ({
  _tag: "Element",
  ref,
  ...(span !== undefined ? { span } : {}),
});

export const makeConnection = (
  elements: readonly ElementNode[],
  span?: SourceSpan,
): ConnectionNode => ({
  _tag: "Connection",
  elements: [...elements],
  ...(span !== undefined ? { span } : {}),
});

export const makeLineSegment = (
  to: Corner,
  elements: readonly (ElementNode | ConnectionNode)[],
  options?: { from?: Corner; fromImplicit?: boolean; span?: SourceSpan },
): LineSegmentNode => ({
  _tag: "LineSegment",
  to,
  elements: [...elements],
  ...(options?.from !== undefined ? { from: options.from } : {}),
  ...(options?.fromImplicit ? { fromImplicit: true as const } : {}),
  ...(options?.span !== undefined ? { span: options.span } : {}),
});

export const makeRoutine = (
  nodes: readonly (ElementNode | ConnectionNode | LineSegmentNode)[],
): Routine => ({
  _tag: "Sequence",
  nodes: [...nodes],
});

export const flattenElements = (routine: Routine | RoutineNode): readonly ElementNode[] => {
  const walk = (node: RoutineNode | Routine): ElementNode[] => {
    switch (node._tag) {
      case "Sequence":
        return node.nodes.flatMap((child) => walk(child));
      case "Element":
        return [node];
      case "Connection":
        return [...node.elements];
      case "LineSegment":
        return node.elements.flatMap((child) => walk(child));
    }
  };
  return walk(routine);
};

export const walkRoutineNodes = (
  routine: Routine,
  visit: (node: RoutineNode, parent: RoutineNode | Routine | null) => void,
): void => {
  const walk = (node: RoutineNode, parent: RoutineNode | Routine | null) => {
    visit(node, parent);
    if (node._tag === "LineSegment") {
      for (const child of node.elements) walk(child, node);
    }
  };
  for (const node of routine.nodes) walk(node, routine);
};
