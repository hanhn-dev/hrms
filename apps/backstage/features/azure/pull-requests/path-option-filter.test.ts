import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { matchesNameOrPath, pathAwareFilterOption } from "./path-option-filter.ts";

describe("matchesNameOrPath", () => {
  it("matches empty query against anything", () => {
    assert.equal(matchesNameOrPath("", "Sprint 63", "TDG HRMS\\Team Sprinter\\Sprint 63"), true);
    assert.equal(matchesNameOrPath("  ", "Sprint 63", "TDG HRMS\\Team Sprinter\\Sprint 63"), true);
  });

  it("matches the display name", () => {
    assert.equal(
      matchesNameOrPath("63", "Sprint 63 (18- Nov - 1-Dec)", "TDG HRMS\\Team Sprinter\\PSI-16\\Sprint 63"),
      true,
    );
  });

  it("matches team name in the path when the label omits it", () => {
    assert.equal(
      matchesNameOrPath(
        "sprinter",
        "Sprint 63 (18- Nov - 1-Dec)",
        "TDG HRMS\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)",
      ),
      true,
    );
  });

  it("rejects when neither name nor path matches", () => {
    assert.equal(
      matchesNameOrPath("ganges", "Sprint 63", "TDG HRMS\\Team Sprinter\\Sprint 63"),
      false,
    );
  });
});

describe("pathAwareFilterOption", () => {
  it("searches both label and value", () => {
    assert.equal(
      pathAwareFilterOption("sprinter", {
        label: "Sprint 63 (18- Nov - 1-Dec)",
        value: "TDG HRMS\\Team Sprinter\\PSI-16\\Sprint 63 (18- Nov - 1-Dec)",
      }),
      true,
    );
    assert.equal(
      pathAwareFilterOption("sprinter", {
        label: "Sprint 1",
        value: "TDG HRMS\\Other Team\\Sprint 1",
      }),
      false,
    );
  });
});
