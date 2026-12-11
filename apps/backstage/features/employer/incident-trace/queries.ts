"use server";

import {
  runDiagnostics,
  searchEmployees as searchEmployeesFromDb,
  type DiagnosticRunResult,
} from "@hrms/db";
import { requireFeature } from "@/shared/auth";
import { getHrmsDb } from "@/shared/db";

export type { DiagnosticRunResult, Finding } from "@hrms/db";

export async function runIncidentTrace(input: {
  employerId: number;
  employee?: string | null;
  feature?: string | null;
}): Promise<DiagnosticRunResult> {
  await requireFeature("employers");
  return runDiagnostics({
    db: await getHrmsDb(),
    employerId: input.employerId,
    employmentNumber: input.employee,
    feature: input.feature,
  });
}

export async function searchIncidentEmployees(
  employerId: number,
  search: string,
) {
  await requireFeature("employers");
  return searchEmployeesFromDb(await getHrmsDb(), employerId, search, 1, 25);
}
