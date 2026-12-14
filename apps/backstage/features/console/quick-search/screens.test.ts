import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { matchingConsoleScreens, screenEmployerIds } from "./screens.ts";

describe("matchingConsoleScreens", () => {
  it("matches a Console screen by name", () => {
    assert.deepEqual(
      matchingConsoleScreens("workflows").map((screen) => screen.label),
      ["Workflows"],
    );
    assert.ok(matchingConsoleScreens("role").some((screen) => screen.label === "Roles"));
    assert.ok(matchingConsoleScreens("wrkflow").some((screen) => screen.label === "Workflows"));
    assert.ok(matchingConsoleScreens("separation").some((screen) => screen.label === "Separation"));
    assert.ok(matchingConsoleScreens("features").some((screen) => screen.label === "Features"));
  });

  it("returns no screens for a short query", () => {
    assert.deepEqual(matchingConsoleScreens("w"), []);
    assert.deepEqual(matchingConsoleScreens(""), []);
  });
});

describe("screenEmployerIds", () => {
  it("keeps the first unique employers", () => {
    assert.deepEqual(screenEmployerIds([4, 4, 0, -1, 8, 9, 10, 11, 12]), [4, 0, 8, 9, 10]);
    assert.deepEqual(screenEmployerIds([]), []);
  });
});
