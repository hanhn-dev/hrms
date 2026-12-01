import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { displayHistoryCell, pendingCellValue } from "./display-value.ts";

describe("pending display remapping helpers", () => {
  it("turns marital status ids into labels via lookup maps", () => {
    const maps = new Map<string, Map<string, string>>([
      ["Marital Status", new Map([["1", "Single"], ["2", "Married"]])],
    ]);
    const oldRaw = pendingCellValue("1", "1");
    const newRaw = pendingCellValue("2", "2");
    assert.equal(displayHistoryCell("Marital Status", oldRaw, maps), "Single");
    assert.equal(displayHistoryCell("Marital Status", newRaw, maps), "Married");
  });

  it("formats wedding dates for pending cells", () => {
    const maps = new Map<string, Map<string, string>>();
    assert.equal(
      displayHistoryCell("Wedding Date", "2020-03-19T00:00:00.000Z", maps),
      "19-Mar-2020",
    );
  });
});
