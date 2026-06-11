import type { ElementRef } from "./ElementRef.ts";
import { makeElementRef } from "./ElementRef.ts";
import type { Corner } from "./Routine.ts";
import {
  makeConnection,
  makeElement,
  makeLineSegment,
  makeRoutine,
  type ConnectionNode,
  type ElementNode,
  type LineSegmentNode,
  type Routine,
  type RoutineNode,
} from "./Routine.ts";

export const insertNode = (routine: Routine, index: number, node: RoutineNode): Routine => {
  const nodes = [...routine.nodes];
  nodes.splice(Math.max(0, Math.min(index, nodes.length)), 0, node);
  return makeRoutine(nodes);
};

export const removeNodeAt = (routine: Routine, index: number): Routine =>
  makeRoutine(routine.nodes.filter((_, i) => i !== index));

export const moveNode = (routine: Routine, fromIndex: number, toIndex: number): Routine => {
  if (fromIndex === toIndex) return routine;
  const nodes = [...routine.nodes];
  const [node] = nodes.splice(fromIndex, 1);
  if (!node) return routine;
  const target = fromIndex < toIndex ? toIndex - 1 : toIndex;
  nodes.splice(Math.max(0, Math.min(target, nodes.length)), 0, node);
  return makeRoutine(nodes);
};

export const replaceNodeAt = (routine: Routine, index: number, node: RoutineNode): Routine => {
  const nodes = [...routine.nodes];
  if (index < 0 || index >= nodes.length) return routine;
  nodes[index] = node;
  return makeRoutine(nodes);
};

export const makeElementNode = (ref: ElementRef): ElementNode => makeElement(ref);

export const makeConnectionNode = (refs: readonly ElementRef[]): ConnectionNode =>
  makeConnection(refs.map((ref) => makeElement(ref)));

export const makeLineSegmentNode = (
  to: Corner,
  refs: readonly ElementRef[],
  from?: Corner,
): LineSegmentNode => {
  const inner: Array<ElementNode | ConnectionNode> =
    refs.length >= 2
      ? [makeConnection(refs.map((ref) => makeElement(ref)))]
      : refs.map((ref) => makeElement(ref));
  return makeLineSegment(to, inner, from !== undefined ? { from } : {});
};

export const parseCopIdInput = (input: string): ElementRef | null => {
  const text = input.trim();
  const ngMatch = /^([IV]+)\.\?$/.exec(text);
  if (ngMatch) {
    return makeElementRef(ngMatch[1]!, "?");
  }
  const match = /^([IV]+)\.(\d+)([a-z])?$/.exec(text);
  if (!match) return null;
  const [, group, number, variant] = match;
  return makeElementRef(group!, number!, variant);
};

export const parseVaultIdInput = (input: string): ElementRef | null => {
  const match = /^(\d+)\.(\d+)$/.exec(input.trim());
  if (!match) return null;
  const vaultId = `${match[1]}.${match[2]}`;
  return { group: "VT", number: match[1]!, variant: match[2]!, copId: vaultId };
};

export const connectionWithRef = (
  connection: ConnectionNode,
  elementIndex: number,
  ref: ElementRef,
): ConnectionNode => ({
  ...connection,
  elements: connection.elements.map((el, i) => (i === elementIndex ? makeElement(ref) : el)),
});

export const connectionWithoutElement = (
  connection: ConnectionNode,
  elementIndex: number,
): ConnectionNode | ElementNode | null => {
  const next = connection.elements.filter((_, i) => i !== elementIndex);
  if (next.length === 0) return null;
  if (next.length === 1) return next[0]!;
  return makeConnection(next);
};

export const connectionWithAddedRef = (
  connection: ConnectionNode,
  ref: ElementRef,
): ConnectionNode => makeConnection([...connection.elements, makeElement(ref)]);

export const mergeNodesIntoConnection = (
  left: RoutineNode,
  right: RoutineNode,
): ConnectionNode | null => {
  const refs: ElementRef[] = [];
  const collect = (node: RoutineNode) => {
    switch (node._tag) {
      case "Element":
        refs.push(node.ref);
        break;
      case "Connection":
        refs.push(...node.elements.map((el) => el.ref));
        break;
      case "LineSegment":
        return false;
    }
    return true;
  };
  if (!collect(left) || !collect(right)) return null;
  if (refs.length < 2) return null;
  return makeConnection(refs.map((ref) => makeElement(ref)));
};

export const splitConnectionAt = (
  connection: ConnectionNode,
  afterIndex: number,
): readonly [RoutineNode, RoutineNode] => {
  const leftRefs = connection.elements.slice(0, afterIndex + 1);
  const rightRefs = connection.elements.slice(afterIndex + 1);
  const left = leftRefs.length === 1 ? leftRefs[0]! : makeConnection(leftRefs);
  const right = rightRefs.length === 1 ? rightRefs[0]! : makeConnection(rightRefs);
  return [left, right];
};
