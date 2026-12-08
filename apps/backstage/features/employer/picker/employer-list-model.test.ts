import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  employerInitials,
  isActiveFlag,
  pageCount,
  paletteIndex,
  rangeLabel,
} from "./employer-list-model.ts";

describe("isActiveFlag", () => {
  it("accepts the shapes the database returns", () => {
    for (const value of [true, 1, "1", "Y", "true"]) {
      assert.equal(isActiveFlag(value), true);
    }
    for (const value of [false, 0, "0", "N", null, undefined]) {
      assert.equal(isActiveFlag(value), false);
    }
  });
});

describe("employerInitials", () => {
  it("uses the first letters of the first two words", () => {
    assert.equal(employerInitials("UNITED CONVEYOR CORPORATION (INDIA)"), "UC");
    assert.equal(employerInitials("nyati group"), "NG");
    assert.equal(employerInitials("Chaitanya"), "C");
  });

  it("skips punctuation and falls back for an empty name", () => {
    assert.equal(employerInitials("(Test) - Cloud"), "TC");
    assert.equal(employerInitials("   "), "?");
    assert.equal(employerInitials(""), "?");
  });
});

describe("paletteIndex", () => {
  it("is stable and stays inside the palette", () => {
    assert.equal(paletteIndex(9, 6), 3);
    assert.equal(paletteIndex(9, 6), paletteIndex(9, 6));
    assert.equal(paletteIndex(-7, 5), 2);
    assert.equal(paletteIndex(4, 0), 0);
  });
});

describe("pageCount and rangeLabel", () => {
  it("rounds the page count up and never goes below one", () => {
    assert.equal(pageCount(245, 25), 10);
    assert.equal(pageCount(25, 25), 1);
    assert.equal(pageCount(0, 25), 1);
  });

  it("labels the visible range", () => {
    assert.equal(rangeLabel(1, 25, 245), "1–25 of 245");
    assert.equal(rangeLabel(10, 25, 245), "226–245 of 245");
    assert.equal(rangeLabel(1, 25, 0), "0 employers");
  });
});
