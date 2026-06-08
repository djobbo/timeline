import { expect, test } from "vite-plus/test";
import { makeElementRef, VALUE_POINTS } from "routine-core";

test("re-exports routine-core", () => {
  expect(makeElementRef("I", "1").copId).toBe("I.1");
  expect(VALUE_POINTS.A).toBe(0.1);
});
