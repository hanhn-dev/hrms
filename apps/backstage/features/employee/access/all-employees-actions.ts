import type { AllEmployeesAccess } from "@hrms/db";

/** Whether the Grant All Employees confirm button should be enabled. */
export function canGrantAllEmployees(
  writesEnabled: boolean,
  access: Pick<
    AllEmployeesAccess,
    "roleId" | "roleHasMyDetailsPage" | "hasAccess"
  >,
): boolean {
  return (
    writesEnabled &&
    access.roleId != null &&
    access.roleHasMyDetailsPage &&
    !access.hasAccess
  );
}

/** Whether the Revoke All Employees confirm button should be enabled. */
export function canRevokeAllEmployees(
  writesEnabled: boolean,
  access: Pick<AllEmployeesAccess, "roleId" | "employeeListed">,
): boolean {
  return writesEnabled && access.roleId != null && access.employeeListed;
}

export function grantAllEmployeesDisabledReason(
  writesEnabled: boolean,
  access: Pick<
    AllEmployeesAccess,
    "roleId" | "roleHasMyDetailsPage" | "hasAccess"
  >,
): string {
  if (!writesEnabled) {
    return "Writes are disabled.";
  }
  if (access.roleId == null) {
    return "Assign a role first.";
  }
  if (!access.roleHasMyDetailsPage) {
    return "Role needs My Details (MenuId 5) in TRolePagesMapping.";
  }
  if (access.hasAccess) {
    return "This employee already has All Employees access.";
  }
  return "";
}

export function revokeAllEmployeesDisabledReason(
  writesEnabled: boolean,
  access: Pick<AllEmployeesAccess, "employeeListed">,
): string {
  if (!writesEnabled) {
    return "Writes are disabled.";
  }
  if (!access.employeeListed) {
    return "This employee is not on the role’s All Employees EmployeeIds list.";
  }
  return "";
}
