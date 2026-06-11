import { expect, test, describe } from "vite-plus/test";
import {
  insertNode,
  makeConnectionNode,
  makeElementNode,
  makeLineSegmentNode,
  mergeNodesIntoConnection,
  moveNode,
  parseCopIdInput,
  removeNodeAt,
  replaceNodeAt,
  splitConnectionAt,
} from "../src/routineEdit.ts";
import { makeElementRef, makeRoutine, makeElement, makeConnection } from "../src/index.ts";

describe("routineEdit", () => {
  const routine = makeRoutine([
    makeElement(makeElementRef("I", "19")),
    makeConnection([
      makeElement(makeElementRef("II", "1")),
      makeElement(makeElementRef("III", "3")),
    ]),
    makeElement(makeElementRef("I", "61")),
  ]);

  test("insertNode", () => {
    const next = insertNode(routine, 1, makeElementNode(makeElementRef("IV", "3")));
    expect(next.nodes).toHaveLength(4);
    expect(next.nodes[1]?._tag).toBe("Element");
  });

  test("removeNodeAt", () => {
    const next = removeNodeAt(routine, 1);
    expect(next.nodes).toHaveLength(2);
  });

  test("moveNode", () => {
    const next = moveNode(routine, 0, 2);
    expect(next.nodes[0]?._tag).toBe("Connection");
    if (next.nodes[1]?._tag === "Element") {
      expect(next.nodes[1].ref.copId).toBe("I.19");
    }
  });

  test("replaceNodeAt", () => {
    const next = replaceNodeAt(routine, 0, makeElementNode(makeElementRef("I", "1")));
    if (next.nodes[0]?._tag === "Element") {
      expect(next.nodes[0].ref.copId).toBe("I.1");
    }
  });

  test("makeConnectionNode and makeLineSegmentNode", () => {
    const conn = makeConnectionNode([makeElementRef("II", "1"), makeElementRef("III", "3")]);
    expect(conn.elements).toHaveLength(2);
    const segment = makeLineSegmentNode("SW", [makeElementRef("II", "1")], "NW");
    expect(segment.from).toBe("NW");
    expect(segment.to).toBe("SW");
  });

  test("parseCopIdInput", () => {
    expect(parseCopIdInput("III.12a")?.copId).toBe("III.12a");
    expect(parseCopIdInput("II.?")?.copId).toBe("II.?");
    expect(parseCopIdInput("bad")).toBeNull();
  });

  test("mergeNodesIntoConnection", () => {
    const merged = mergeNodesIntoConnection(
      makeElement(makeElementRef("I", "1")),
      makeElement(makeElementRef("II", "1")),
    );
    expect(merged?.elements).toHaveLength(2);
  });

  test("splitConnectionAt", () => {
    const connection = makeConnectionNode([makeElementRef("II", "1"), makeElementRef("III", "3")]);
    const [left, right] = splitConnectionAt(connection, 0);
    expect(left._tag).toBe("Element");
    expect(right._tag).toBe("Element");
  });
});
