import {
  getAllEmployeesAccess,
  getEmployeeLocationBuScope,
  loadEmployeeAccess,
} from "@hrms/db";
import { requireFeature } from "@/shared/auth";
import { getHrmsDb } from "@/shared/db";
import { requireResolvedEmployee } from "@/shared/employee";

export type {
  AccessNode,
  AllEmployeesAccess,
  EmployeeLocationBuScope,
  MenuAccessRow,
  TabAccessRow,
} from "@hrms/db";

export async function getEmployeeAccess(
  employerId: number,
  employmentNumber: string,
) {
  await requireFeature("employers");
  const identity = await requireResolvedEmployee(employerId, employmentNumber);
  const db = await getHrmsDb();
  const [access, locationBuScope, allEmployees] = await Promise.all([
    loadEmployeeAccess(db, {
      employerId,
      userId: identity.userId,
      roleId: identity.roleId,
    }),
    getEmployeeLocationBuScope(db, {
      employerId,
      employeeId: identity.employeeId,
      userId: identity.userId,
      roleId: identity.roleId,
    }),
    getAllEmployeesAccess(db, {
      employerId,
      roleId: identity.roleId,
      employeeId: identity.employeeId,
    }),
  ]);
  return {
    ...access,
    userId: identity.userId,
    roleId: identity.roleId,
    roleName: identity.roleName,
    employeeId: identity.employeeId,
    locationBuScope,
    allEmployees,
  };
}
