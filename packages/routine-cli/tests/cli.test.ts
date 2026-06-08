import { expect, test } from "vite-plus/test";
import { formatReport, parseApparatus, parseLevel } from "../src/index.ts";

test("parseApparatus", () => {
  expect(parseApparatus("fx")).toBe("FX");
  expect(parseApparatus("PH")).toBe("PH");
});

test("parseLevel", () => {
  expect(parseLevel("Senior")).toBe("senior");
});

test("formatReport includes total", () => {
  const output = formatReport({
    diagnostics: [],
    score: {
      elementValues: [],
      elementValueTotal: 2.0,
      groupRequirements: { awards: [], total: 2.0, missingGroups: [] },
      connectionBonus: { awards: [], total: 0.1, diagnostics: [] },
      total: 4.1,
      countingIndices: [],
      nonCountingIndices: [],
    },
    context: {} as never,
  });
  expect(output).toContain("4.1");
});
