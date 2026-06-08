import { expect, test, describe } from "vite-plus/test";
import {
  parseSource,
  encodeRoutine,
  makeRoutine,
  makeElement,
  makeConnection,
  makeElementRef,
  tokenize,
} from "../src/index.ts";

describe("Lexer + Parser", () => {
  test("I.19, II.1+III.3, IV.3", () => {
    const routine = parseSource("I.19, II.1+III.3, IV.3");
    expect(routine.nodes).toHaveLength(3);
    expect(routine.nodes[1]?._tag).toBe("Connection");
  });

  test("(NW->SW I.5, II.3) line segment with ASCII arrow", () => {
    const routine = parseSource("(NW->SW I.5, II.3)");
    expect(routine.nodes[0]?._tag).toBe("LineSegment");
    if (routine.nodes[0]?._tag === "LineSegment") {
      expect(routine.nodes[0].from).toBe("NW");
      expect(routine.nodes[0].to).toBe("SW");
    }
  });

  test("II.? NG ref", () => {
    const routine = parseSource("II.?");
    expect(routine.nodes[0]?._tag).toBe("Element");
    if (routine.nodes[0]?._tag === "Element") {
      expect(routine.nodes[0].ref.copId).toBe("II.?");
    }
  });

  test("III.12a variant", () => {
    const routine = parseSource("III.12a");
    if (routine.nodes[0]?._tag === "Element") {
      expect(routine.nodes[0].ref.variant).toBe("a");
    }
  });

  test("// comment stripped", () => {
    const tokens = tokenize("// note\nI.1");
    const refs = tokens.filter((t) => t.type === "ElementRef");
    expect(refs).toHaveLength(1);
  });

  test("round-trip structural equality", () => {
    const source = "I.19, II.1+III.3, I.61";
    const routine = parseSource(source);
    const encoded = encodeRoutine(routine);
    const reparsed = parseSource(encoded);
    expect(encodeRoutine(reparsed)).toBe(encoded);
  });

  test("line segment round-trip", () => {
    const source = "(NW→SW II.1+III.3)";
    const routine = parseSource(source);
    const encoded = encodeRoutine(routine);
    expect(parseSource(encoded).nodes[0]?._tag).toBe("LineSegment");
  });

  test("implicit start corner (→TO)", () => {
    const routine = parseSource("(NW→SW II.1), (→NW II.2)");
    const segment = routine.nodes[1];
    expect(segment?._tag).toBe("LineSegment");
    if (segment?._tag === "LineSegment") {
      expect(segment.from).toBeUndefined();
      expect(segment.fromImplicit).toBe(true);
      expect(segment.to).toBe("NW");
    }
  });

  test("encode deterministic output", () => {
    const routine = makeRoutine([
      makeConnection([
        makeElement(makeElementRef("II", "1")),
        makeElement(makeElementRef("III", "3")),
      ]),
    ]);
    expect(encodeRoutine(routine)).toBe("II.1+III.3");
  });
});
