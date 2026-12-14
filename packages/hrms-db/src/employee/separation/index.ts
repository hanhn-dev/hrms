import type { HrmsDb } from "../../shared/client";
import { requireResolvedEmployee } from "../../shared/employee";
import { asIso } from "../../shared/iso";
import { listDeactivationBlockers, type DeactivationBlocker } from "../../employer/separation/blockers";
import {
  getCaseExitInterview,
  getCaseFnf,
  getEmployeeDeactivation,
  listResignationClearance,
  listTerminationClearance,
  type ClearanceActivity,
  type DeactivationView,
  type ExitInterviewView,
  type FnfView,
} from "../../employer/separation/detail";
import { listResignations, listTerminations, type ResignationListItem, type TerminationListItem } from "../../employer/separation/lists";
import { SEPARATION_CHILD_CAP } from "../../employer/separation/status";

export type EmployeeSeparationSnapshot = {
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  isActive: string | null;
  lastWorkingDate: string | null;
  dateOfTermination: string | null;
  deactivationDate: string | null;
  resignations: ResignationListItem[];
  terminations: TerminationListItem[];
  latestOpen:
    | { kind: "resignation"; caseId: number; approveStatus: string | null }
    | { kind: "termination"; caseId: number; approveStatus: string | null }
    | null;
  clearance: ClearanceActivity[];
  interview: ExitInterviewView | null;
  fnf: FnfView;
  deactivation: DeactivationView;
  blockers: DeactivationBlocker[];
};

export async function getEmployeeSeparation(
  db: HrmsDb,
  employerId: number,
  employmentNumber: string,
): Promise<EmployeeSeparationSnapshot> {
  const employee = await requireResolvedEmployee(db, employerId, employmentNumber);
  const profile = await db.$queryRaw<
    Array<{
      IsActive: string | null;
      DeactivationDate: Date | string | null;
      LastWorkingDate: Date | string | null;
      DOT: Date | string | null;
    }>
  >`
    SELECT TOP (1)
        Employee.IsActive,
        Employee.DeactivationDate,
        EmployeeInfo.LastWorkingDate,
        EmployeeInfo.DOT
    FROM dbo.TEmployee AS Employee
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = Employee.EmployeeId
    WHERE Employee.EmployeeId = ${employee.employeeId}
  `;

  const resignationPage = await listResignations(db, employerId, {
    page: 1,
    pageSize: 100,
    status: "all",
    employeeId: employee.employeeId,
  });
  const terminationPage = await listTerminations(db, employerId, {
    page: 1,
    pageSize: 100,
    status: "all",
    employeeId: employee.employeeId,
  });
  const resignations = resignationPage.rows.slice(0, SEPARATION_CHILD_CAP);
  const terminations = terminationPage.rows.slice(0, SEPARATION_CHILD_CAP);

  const openResignation = resignations.find(
    (row) => !row.isClosed && row.approveStatus !== "Rejected" && row.approveStatus !== "Pullback",
  );
  const openTermination = terminations.find(
    (row) => !row.isClosed && row.approveStatus !== "Pullback",
  );
  const latestOpen = openResignation
    ? {
        kind: "resignation" as const,
        caseId: openResignation.resignationDetailId,
        approveStatus: openResignation.approveStatus,
      }
    : openTermination
      ? {
          kind: "termination" as const,
          caseId: openTermination.terminationDetailId,
          approveStatus: openTermination.approveStatus,
        }
      : null;

  const clearance: ClearanceActivity[] = [];
  for (const row of resignations.slice(0, 20)) {
    clearance.push(...(await listResignationClearance(db, row.resignationDetailId)));
    if (clearance.length >= SEPARATION_CHILD_CAP) break;
  }
  if (clearance.length < SEPARATION_CHILD_CAP) {
    for (const row of terminations.slice(0, 20)) {
      clearance.push(...(await listTerminationClearance(db, row.terminationDetailId)));
      if (clearance.length >= SEPARATION_CHILD_CAP) break;
    }
  }

  const interviewCase = latestOpen ?? (resignations[0]
    ? { kind: "resignation" as const, caseId: resignations[0].resignationDetailId }
    : terminations[0]
      ? { kind: "termination" as const, caseId: terminations[0].terminationDetailId }
      : null);
  const interview = interviewCase
    ? await getCaseExitInterview(
        db,
        employee.employeeId,
        interviewCase.caseId,
        interviewCase.kind === "termination" ? "Termination" : "Resignation",
      )
    : null;

  const fnf = latestOpen
    ? await getCaseFnf(
        db,
        employee.employeeId,
        latestOpen.kind === "resignation" ? latestOpen.caseId : null,
        latestOpen.kind === "termination" ? latestOpen.caseId : null,
      )
    : resignations[0]
      ? await getCaseFnf(db, employee.employeeId, resignations[0].resignationDetailId, null)
      : terminations[0]
        ? await getCaseFnf(db, employee.employeeId, null, terminations[0].terminationDetailId)
        : { masters: [], snapshots: [], recoveries: [], leaves: [], payableDays: [] };

  const deactivation = await getEmployeeDeactivation(
    db,
    employerId,
    employee.employeeId,
    null,
    latestOpen?.kind === "resignation" ? latestOpen.caseId : resignations[0]?.resignationDetailId ?? null,
  );
  const blockers = await listDeactivationBlockers(db, employee.employeeId);
  const row = profile[0];

  return {
    employeeId: employee.employeeId,
    employmentNumber: employee.employmentNumber,
    fullName: employee.fullName,
    isActive: row?.IsActive == null ? null : String(row.IsActive),
    lastWorkingDate: asIso(row?.LastWorkingDate),
    dateOfTermination: asIso(row?.DOT),
    deactivationDate: asIso(row?.DeactivationDate),
    resignations,
    terminations,
    latestOpen,
    clearance: clearance.slice(0, SEPARATION_CHILD_CAP),
    interview,
    fnf,
    deactivation,
    blockers,
  };
}
