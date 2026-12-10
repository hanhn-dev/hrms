import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  ALL_EMPLOYEES_TAB_ID,
  MY_DETAILS_MENU_ID,
  allEmployeesAccessPreviewRows,
  appendEmployeeId,
  employeeIdInList,
  removeEmployeeId,
  type AllEmployeesAccess,
} from "./all-employees.ts";

describe("all-employees EmployeeIds helpers", () => {
  it("detects a listed employee (positive)", () => {
    assert.equal(employeeIdInList("10,20,30", 20), true);
  });

  it("rejects a missing employee (negative)", () => {
    assert.equal(employeeIdInList("10,20,30", 99), false);
    assert.equal(employeeIdInList(null, 10), false);
    assert.equal(employeeIdInList("", 10), false);
  });

  it("trims tokens and skips junk (edge)", () => {
    assert.equal(employeeIdInList(" 10 , xx , 20 ", 20), true);
    assert.equal(employeeIdInList(" 10 , xx , 20 ", 10), true);
  });

  it("appends without duplicating (positive)", () => {
    assert.equal(appendEmployeeId("10,20", 30), "10,20,30");
    assert.equal(appendEmployeeId("10,20", 20), "10,20");
  });

  it("appends onto empty / null (edge)", () => {
    assert.equal(appendEmployeeId(null, 7), "7");
    assert.equal(appendEmployeeId("  ", 7), "7");
  });

  it("removes an employee and nulls when empty (positive)", () => {
    assert.equal(removeEmployeeId("10,20,30", 20), "10,30");
    assert.equal(removeEmployeeId("10", 10), null);
  });

  it("leaves the list unchanged when the id is absent (negative)", () => {
    assert.equal(removeEmployeeId("10,20", 99), "10,20");
    assert.equal(removeEmployeeId(null, 99), null);
  });
});

describe("all-employees constants and preview", () => {
  it("uses My Details menu 5 and tab 59", () => {
    assert.equal(MY_DETAILS_MENU_ID, 5);
    assert.equal(ALL_EMPLOYEES_TAB_ID, 59);
  });

  it("flattens access state for ConfirmWriteModal (positive)", () => {
    const access: AllEmployeesAccess = {
      roleId: 3,
      employeeId: 100,
      employerId: 248,
      menuId: MY_DETAILS_MENU_ID,
      tabId: ALL_EMPLOYEES_TAB_ID,
      active: true,
      inactive: false,
      employeeListed: true,
      roleHasMyDetailsPage: true,
      hasAccess: true,
      row: {
        roleWisePageId: 1,
        roleId: 3,
        employerId: 248,
        menuId: 5,
        tabId: 59,
        activeFlag: "Y",
        inActiveFlag: "N",
        employeeIds: "100",
        source: "employer",
      },
    };
    assert.deepEqual(allEmployeesAccessPreviewRows(access), [
      {
        RoleId: 3,
        EmployerId: 248,
        MenuId: 5,
        TabId: 59,
        ActiveFlag: "Y",
        InActiveFlag: "N",
        EmployeeListed: "Y",
        HasAccess: "Y",
        RoleHasMyDetailsPage: "Y",
        Source: "employer",
        RoleWisePageId: 1,
        EmployeeIds: "100",
      },
    ]);
  });
});
