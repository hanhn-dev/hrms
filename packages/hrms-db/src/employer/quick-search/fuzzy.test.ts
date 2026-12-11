import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { fuzzyDistance, fuzzyLikePatterns, mergeFuzzyHits, needsFuzzy } from "./fuzzy.ts";
import { likeContains } from "../../shared/page.ts";

describe("fuzzyLikePatterns", () => {
  it("adds the corrected spelling for a transposed query", () => {
    const patterns = fuzzyLikePatterns("nmae");
    assert.ok(patterns.includes(likeContains("name")));
  });

  it("adds the corrected spelling for an extra typed character", () => {
    const patterns = fuzzyLikePatterns("naame");
    assert.ok(patterns.includes(likeContains("name")));
  });

  it("adds a one-character wildcard for a substitution", () => {
    const patterns = fuzzyLikePatterns("nime");
    assert.ok(patterns.includes("%n_me%"));
  });

  it("skips fuzzy patterns for short or digit-only queries", () => {
    assert.deepEqual(fuzzyLikePatterns("nm"), []);
    assert.deepEqual(fuzzyLikePatterns("00003"), []);
    assert.deepEqual(fuzzyLikePatterns("12"), []);
  });

  it("ranks a transposed spelling ahead of a shorter accidental match", () => {
    const merged = mergeFuzzyHits(
      "nmae",
      [],
      [
        { id: "mae", text: "John Mae Wilson" },
        { id: "name", text: "Employee First Name" },
      ],
      (row) => row.id,
      (row) => row.text,
      8,
    );
    assert.equal(merged[0]?.id, "name");
    assert.equal(merged.some((row) => row.id === "mae"), false);
    assert.equal(fuzzyDistance("nmae", "Employee First Name"), 1);
    assert.equal(needsFuzzy("nmae", 0), true);
    assert.equal(needsFuzzy("Name", 8), false);
    assert.equal(needsFuzzy("00003", 0), false);
  });

  it("escapes LIKE wildcards in the typed text", () => {
    const patterns = fuzzyLikePatterns("a_me");
    assert.ok(patterns.some((pattern) => pattern.includes("[_]")));
    assert.equal(patterns.includes(likeContains("a_me")), false);
  });
});
