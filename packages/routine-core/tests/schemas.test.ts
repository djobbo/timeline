import { expect, test, describe } from "vite-plus/test";
import * as Schema from "effect/Schema";
import {
  ElementRef,
  makeElementRef,
  validateCopId,
  makeRoutine,
  makeElement,
  makeConnection,
  makeLineSegment,
  flattenElements,
  Routine,
  DScoreResult,
  diagnostic,
  mergeDiagnostics,
} from "../src/index.ts";

describe("ElementRef", () => {
  test("round-trip encode/decode", () => {
    const ref = makeElementRef("III", "12", "a");
    expect(ref.copId).toBe("III.12a");
    const decoded = Schema.decodeUnknownSync(ElementRef)(ref);
    expect(decoded).toEqual(ref);
  });

  test("copId validation detects mismatch", () => {
    const ref = { group: "I", number: "1", copId: "II.1" };
    const result = validateCopId(ref);
    expect(result?.code).toBe("COP_ID_MISMATCH");
  });

  test("NG copId", () => {
    const ref = makeElementRef("II", "?");
    expect(ref.copId).toBe("II.?");
    expect(validateCopId(ref)).toBeNull();
  });
});

describe("Routine", () => {
  test("flatten order: Sequence → LineSegment → Connection", () => {
    const routine = makeRoutine([
      makeElement(makeElementRef("I", "19")),
      makeLineSegment(
        "SW",
        [
          makeConnection([
            makeElement(makeElementRef("II", "1")),
            makeElement(makeElementRef("III", "3")),
          ]),
        ],
        { from: "NW" },
      ),
      makeElement(makeElementRef("I", "61")),
    ]);
    const flat = flattenElements(routine);
    expect(flat.map((e) => e.ref.copId)).toEqual(["I.19", "II.1", "III.3", "I.61"]);
  });
});

describe("LintReport utilities", () => {
  test("mergeDiagnostics combines sources", () => {
    const a = [diagnostic("A", "info", "a")];
    const b = [diagnostic("B", "warning", "b")];
    expect(mergeDiagnostics(a, b)).toHaveLength(2);
  });

  test("DScoreResult schema accepts shell shape", () => {
    const shell = {
      elementValues: [],
      elementValueTotal: 0,
      groupRequirements: { awards: [], total: 0, missingGroups: [] },
      connectionBonus: { awards: [], total: 0, diagnostics: [] },
      total: 0,
      countingIndices: [],
      nonCountingIndices: [],
    };
    expect(Schema.is(DScoreResult)(shell)).toBe(true);
  });
});

describe("Routine schema", () => {
  test("round-trip routine", () => {
    const routine = makeRoutine([makeElement(makeElementRef("I", "1"))]);
    const decoded = Schema.decodeUnknownSync(Routine)(routine);
    expect(decoded._tag).toBe("Sequence");
  });
});
