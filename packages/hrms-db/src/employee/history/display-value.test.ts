import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  formatHistoryDateDisplay,
  mergeEventsByStampEditor,
  pendingCellValue,
  resolveMappedValue,
} from "./display-value.ts";
import type { HistoryChangeEvent } from "./types.ts";

describe("pendingCellValue", () => {
  it("prefers the label when TextValue is a numeric id", () => {
    assert.equal(pendingCellValue("2", "Married"), "Married");
  });

  it("uses TextValue when both are text", () => {
    assert.equal(pendingCellValue("Married", "2"), "Married");
  });

  it("falls back to raw when text is empty", () => {
    assert.equal(pendingCellValue("", "1"), "1");
    assert.equal(pendingCellValue(null, "1"), "1");
  });
});

describe("formatHistoryDateDisplay", () => {
  it("formats ISO dates as dd-MMM-yyyy", () => {
    assert.equal(formatHistoryDateDisplay("2020-03-19T00:00:00.000Z"), "19-Mar-2020");
  });

  it("returns empty for sentinel 1900 dates", () => {
    assert.equal(formatHistoryDateDisplay("1900-01-01T00:00:00.000Z"), "");
  });
});

describe("resolveMappedValue", () => {
  it("resolves single and CSV ids", () => {
    const map = new Map([
      ["1", "English"],
      ["2", "Hindi"],
    ]);
    assert.equal(resolveMappedValue("1", map), "English");
    assert.equal(resolveMappedValue("1,2", map), "English & Hindi");
  });

  it("leaves unknown values alone", () => {
    assert.equal(resolveMappedValue("9", new Map([["1", "English"]])), "9");
  });
});

describe("mergeEventsByStampEditor", () => {
  it("merges matching stamp/editor/section events", () => {
    const left: HistoryChangeEvent = {
      timeStamp: "2026-11-30T11:11:46.000Z",
      editor: { name: "Rahul", id: "7008" },
      section: "Personal Details",
      changes: [
        {
          field: "Marital Status",
          oldValue: "Single",
          newValue: "Married",
          changeType: "MODIFIED",
        },
      ],
    };
    const right: HistoryChangeEvent = {
      ...left,
      changes: [
        {
          field: "Custom Field",
          oldValue: "NOT SET",
          newValue: "Yes",
          changeType: "ADDED",
        },
      ],
    };
    const merged = mergeEventsByStampEditor([left], [right]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.changes.length, 2);
  });
});
