import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { filterEventsByFields } from "./load.ts";
import type { HistoryChangeEvent } from "./types.ts";

const sample: HistoryChangeEvent[] = [
  {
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
      {
        field: "Wedding Date",
        oldValue: "NOT SET",
        newValue: "19-Mar-2020",
        changeType: "MODIFIED",
      },
      {
        field: "Custom A",
        oldValue: "NOT SET",
        newValue: "Yes",
        changeType: "ADDED",
      },
    ],
  },
  {
    timeStamp: "2026-11-29T10:00:00.000Z",
    editor: { name: "Rahul", id: "7008" },
    section: "Personal Details",
    changes: [
      {
        field: "Gender",
        oldValue: "Male",
        newValue: "Female",
        changeType: "MODIFIED",
      },
    ],
  },
];

describe("filterEventsByFields", () => {
  it("returns all events when the filter is empty", () => {
    assert.equal(filterEventsByFields(sample, []).length, 2);
  });

  it("keeps only matching fields and drops empty events", () => {
    const filtered = filterEventsByFields(sample, ["Custom A", "Wedding Date"]);
    assert.equal(filtered.length, 1);
    assert.deepEqual(
      filtered[0]?.changes.map((change) => change.field),
      ["Wedding Date", "Custom A"],
    );
  });

  it("matches field names case-insensitively", () => {
    const filtered = filterEventsByFields(sample, ["gender"]);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.changes[0]?.field, "Gender");
  });
});
