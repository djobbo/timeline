import { expect, test, describe } from "vite-plus/test";
import { Effect } from "effect";
import { fxOptions, parseSource } from "routine-core";
import {
  greedySelect,
  cvPoints,
  computeConnectionBonus,
  computeDScore,
  CodeOfPoints,
  runLintString,
} from "routine-lint";

const resolveFx = async (source: string) => {
  const routine = parseSource(source);
  return Effect.runPromise(
    Effect.gen(function* () {
      const cop = yield* CodeOfPoints;
      return yield* cop.resolveRoutine(routine, fxOptions("senior"));
    }).pipe(Effect.provide(CodeOfPoints.layerFX2025)) as Effect.Effect<
      import("routine-core").ResolvedRoutine,
      never,
      never
    >,
  );
};

describe("CountingSelector", () => {
  test("8 elements all counting", async () => {
    const resolved = await resolveFx("I.19, II.1, II.2, III.1, III.3, IV.1, IV.3, IV.5");
    const result = greedySelect(resolved);
    expect(result.counting).toHaveLength(8);
    expect(result.nonCounting).toHaveLength(0);
  });

  test("9 elements drops lowest value", async () => {
    const resolved = await resolveFx("I.1, I.2, I.3, II.1, II.2, III.1, III.3, IV.1, IV.3");
    const result = greedySelect(resolved);
    expect(result.counting).toHaveLength(8);
    expect(result.nonCounting).toHaveLength(1);
    expect(result.nonCounting[0]?.element.ref.copId).toBe("I.2");
  });

  test("NG wins counting slot", async () => {
    const resolved = await resolveFx("I.1, I.2, I.3, II.1, II.2, III.1, III.3, IV.1, II.?");
    const result = greedySelect(resolved);
    expect(result.counting.some((c) => c.element.ref.number === "?")).toBe(true);
  });
});

describe("ConnectionBonus", () => {
  test("cvPoints B+D = 0.1", () => {
    expect(cvPoints("D", "B")).toBe(0.1);
  });

  test("cvPoints D+D = 0.2", () => {
    expect(cvPoints("D", "D")).toBe(0.2);
  });

  test("chain awards both pairs", async () => {
    const routine = parseSource("II.1+III.3+IV.3");
    const resolved = await resolveFx("II.1+III.3+IV.3");
    const counting = greedySelect(resolved);
    const ctx = {
      options: fxOptions("senior"),
      routine,
      resolved,
      counting,
    };
    const cv = computeConnectionBonus(ctx, []);
    expect(cv.total).toBeCloseTo(0.3);
  });
});

describe("DScore", () => {
  test("includes CV in total", async () => {
    const routine = parseSource("I.19, II.1, II.2, III.1, III.3, IV.1, IV.3, II.1+III.3");
    const resolved = await resolveFx("I.19, II.1, II.2, III.1, III.3, IV.1, IV.3, II.1+III.3");
    const counting = greedySelect(resolved);
    const ctx = { options: fxOptions("senior"), routine, resolved, counting };
    const cv = computeConnectionBonus(ctx, []);
    const score = computeDScore(ctx, cv);
    expect(score.total).toBeGreaterThan(score.elementValueTotal);
  });
});

describe("Rules", () => {
  test("duplicate element", async () => {
    const report = await runLintString(
      "I.1, I.1, II.1, II.2, III.1, III.3, IV.1, IV.3",
      fxOptions("senior"),
    );
    expect(report.diagnostics.some((d) => d.code === "DUPLICATE_ELEMENT")).toBe(true);
  });

  test("partial routine warning", async () => {
    const report = await runLintString("I.1, II.1, III.1, IV.1, I.19", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "PARTIAL_ROUTINE")).toBe(true);
  });

  test("line segment info", async () => {
    const report = await runLintString("(NW→SW II.1)", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "LINE_SEGMENT")).toBe(true);
  });
});

describe("E2E", () => {
  test("senior FX routine produces LintReport", async () => {
    const report = await runLintString("I.19, (NW→SW II.1+III.3), I.61", fxOptions("senior"));
    expect(report.score.total).toBeGreaterThan(0);
    expect(report.context).toBeDefined();
  });

  test("invalid string fails parse", async () => {
    await expect(runLintString("I", fxOptions("senior"))).rejects.toThrow();
  });
});

describe("Floor path", () => {
  test("discontinuity when restarting from wrong corner", async () => {
    const report = await runLintString("(NW→SW II.1), (NW→SW II.2)", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "FLOOR_SEGMENT_DISCONTINUITY")).toBe(true);
  });

  test("implicit start corner continues from previous end", async () => {
    const report = await runLintString("(NW→SW II.1), (→NW II.2)", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "FLOOR_SEGMENT_DISCONTINUITY")).toBe(false);
    expect(
      report.diagnostics.some(
        (d) => d.code === "LINE_SEGMENT" && d.message.includes("SW→NW (implicit start)"),
      ),
    ).toBe(true);
  });

  test("same diagonal three times in a row", async () => {
    const report = await runLintString("(NW→SE II.1), (→NW II.2), (→SE II.3)", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "SAME_DIAGONAL_LIMIT")).toBe(true);
  });

  test("same diagonal twice in a row is allowed", async () => {
    const report = await runLintString("(NW→SE II.1), (→NW II.2)", fxOptions("senior"));
    expect(report.diagnostics.some((d) => d.code === "SAME_DIAGONAL_LIMIT")).toBe(false);
  });
});

describe("Apparatus", () => {
  test("PH routine lints", async () => {
    const report = await runLintString("I.1, II.1, II.3, III.1, III.3, I.2, II.5, IV.2", {
      apparatus: "PH",
      level: "senior",
      cycle: "2025-2028",
    });
    expect(report.score.total).toBeGreaterThan(0);
  });

  test("VT single vault", async () => {
    const report = await runLintString("5.2", {
      apparatus: "VT",
      level: "senior",
      cycle: "2025-2028",
      vaultCount: 1,
    });
    expect(report.score.total).toBe(5.2);
  });
});
