import { expect, test, describe } from "vite-plus/test";
import {
  parseSource,
  encodeRoutine,
  resolveFloorSegments,
  sameDiagonalStreakViolations,
  collectFloorSegments,
} from "../src/index.ts";

describe("FloorPath", () => {
  test("implicit start corner parses and resolves from previous segment end", () => {
    const routine = parseSource("(NW→SW II.1), (→NW II.2)");
    const segments = collectFloorSegments(routine);
    const { resolved, errors } = resolveFloorSegments(segments);

    expect(errors).toEqual([]);
    expect(resolved).toHaveLength(2);
    expect(resolved[0]).toMatchObject({ from: "NW", to: "SW", implicitFrom: false });
    expect(resolved[1]).toMatchObject({ from: "SW", to: "NW", implicitFrom: true });
  });

  test("discontinuity when explicit start does not match previous end", () => {
    const routine = parseSource("(NW→SW II.1), (NW→SW II.2)");
    const { errors } = resolveFloorSegments(collectFloorSegments(routine));

    expect(errors.some((e) => e.code === "FLOOR_SEGMENT_DISCONTINUITY")).toBe(true);
  });

  test("same corner after implicit start is invalid", () => {
    const routine = parseSource("(NW→SW II.1), (→SW II.2)");
    const { errors } = resolveFloorSegments(collectFloorSegments(routine));

    expect(errors.some((e) => e.code === "FLOOR_SEGMENT_SAME_CORNER")).toBe(true);
  });

  test("three consecutive diagonal uses violates limit", () => {
    const routine = parseSource("(NW→SE II.1), (→NW II.2), (→SE II.3)");
    const { resolved } = resolveFloorSegments(collectFloorSegments(routine));
    const violations = sameDiagonalStreakViolations(resolved);

    expect(violations).toHaveLength(1);
    expect(violations[0]?.streak).toBe(3);
    expect(violations[0]?.diagonal).toBe("NW-SE");
  });

  test("two consecutive diagonal uses are allowed", () => {
    const routine = parseSource("(NW→SE II.1), (→NW II.2)");
    const { resolved } = resolveFloorSegments(collectFloorSegments(routine));
    const violations = sameDiagonalStreakViolations(resolved);

    expect(violations).toHaveLength(0);
  });

  test("implicit start round-trips through encode", () => {
    const source = "(NW→SW II.1), (→NW II.2)";
    const encoded = encodeRoutine(parseSource(source));
    expect(encoded).toBe(source);
  });
});
