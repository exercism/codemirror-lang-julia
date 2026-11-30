import { expect, test } from "bun:test";
import { juliaLanguage } from "../src/index";

test("the language is called julia", () => {
  expect(juliaLanguage.name).toBe("julia");
});
