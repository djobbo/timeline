import { expect, test, describe } from "vite-plus/test";
import { buildLookup, fx2025, validateCopData } from "../src/index.ts";

describe("cop-data", () => {
  test("fx data validates without duplicate copIds", () => {
    expect(validateCopData(fx2025)).toEqual([]);
  });

  test("lookup resolves I.19", () => {
    const lookup = buildLookup(fx2025);
    expect(lookup.get("I.19")?.value).toBe("B");
  });

  test("all apparatus files have elements", () => {
    expect(fx2025.elements.length).toBeGreaterThan(20);
  });
});
