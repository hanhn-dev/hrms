import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { AllEmployeesAccess } from "@hrms/db";
import { ALL_EMPLOYEES_TAB_ID, MY_DETAILS_MENU_ID } from "@hrms/db";
import {
  canGrantAllEmployees,
  canRevokeAllEmployees,
  grantAllEmployeesDisabledReason,
  revokeAllEmployeesDisabledReason,
} from "./all-employees-actions.ts";

function baseAccess(
  overrides: Partial<AllEmployeesAccess> = {},
): AllEmployeesAccess {
  return {
    roleId: 3,
    employeeId: 100,
    employerId: 248,
    menuId: MY_DETAILS_MENU_ID,
    tabId: ALL_EMPLOYEES_TAB_ID,
    active: false,
    inactive: false,
    employeeListed: false,
    roleHasMyDetailsPage: true,
    hasAccess: false,
    row: {
      roleWisePageId: null,
      roleId: 3,
      employerId: 248,
      menuId: 5,
      tabId: 59,
      activeFlag: null,
      inActiveFlag: null,
      employeeIds: null,
      source: "none",
    },
    ...overrides,
  };
}

describe("All Employees card actions", () => {
  it("allows grant when writes are on and access is missing (positive)", () => {
    assert.equal(canGrantAllEmployees(true, baseAccess()), true);
    assert.equal(grantAllEmployeesDisabledReason(true, baseAccess()), "");
  });

  it("blocks grant when already entitled or writes off (negative)", () => {
    assert.equal(
      canGrantAllEmployees(true, baseAccess({ hasAccess: true })),
      false,
    );
    assert.equal(canGrantAllEmployees(false, baseAccess()), false);
    assert.match(
      grantAllEmployeesDisabledReason(true, baseAccess({ hasAccess: true })),
      /already has/,
    );
  });

  it("blocks grant when role lacks My Details mapping (edge)", () => {
    assert.equal(
      canGrantAllEmployees(
        true,
        baseAccess({ roleHasMyDetailsPage: false }),
      ),
      false,
    );
    assert.equal(
      canGrantAllEmployees(true, baseAccess({ roleId: null })),
      false,
    );
    assert.match(
      grantAllEmployeesDisabledReason(
        true,
        baseAccess({ roleHasMyDetailsPage: false }),
      ),
      /MenuId 5/,
    );
  });

  it("allows revoke only when the employee is listed (positive)", () => {
    assert.equal(
      canRevokeAllEmployees(true, baseAccess({ employeeListed: true })),
      true,
    );
    assert.equal(
      revokeAllEmployeesDisabledReason(
        true,
        baseAccess({ employeeListed: true }),
      ),
      "",
    );
  });

  it("blocks revoke when not listed (negative)", () => {
    assert.equal(canRevokeAllEmployees(true, baseAccess()), false);
    assert.match(
      revokeAllEmployeesDisabledReason(true, baseAccess()),
      /not on the role/,
    );
  });
});
