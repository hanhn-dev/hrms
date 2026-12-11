import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { roleGrantOptionLabel } from "./role-grant-label.ts";

describe("roleGrantOptionLabel", () => {
  it("shows the menu name and id", () => {
    assert.equal(
      roleGrantOptionLabel({
        menuId: 25,
        menuName: "View Organization Chart",
        isActive: true,
        alreadyGranted: false,
      }),
      "View Organization Chart (25)",
    );
  });

  it("marks an inactive item", () => {
    assert.equal(
      roleGrantOptionLabel({
        menuId: 25,
        menuName: "View Organization Chart",
        isActive: false,
        alreadyGranted: false,
      }),
      "View Organization Chart (25) (inactive)",
    );
  });

  it("marks an item that is already granted", () => {
    assert.equal(
      roleGrantOptionLabel({
        menuId: 25,
        menuName: "  ",
        isActive: true,
        alreadyGranted: true,
      }),
      "Menu 25 (25) — already granted",
    );
  });
});
