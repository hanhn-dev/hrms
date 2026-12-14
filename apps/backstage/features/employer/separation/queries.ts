import {
  getCaseBlacklist as getCaseBlacklistFromDb,
  getCaseExitInterview as getCaseExitInterviewFromDb,
  getCaseFnf as getCaseFnfFromDb,
  getEmployeeDeactivation as getEmployeeDeactivationFromDb,
  getEmployeeSeparation as getEmployeeSeparationFromDb,
  getResignationCase as getResignationCaseFromDb,
  getSeparationConfiguration as getSeparationConfigurationFromDb,
  getTerminationCase as getTerminationCaseFromDb,
  listClearanceActivities as listClearanceActivitiesFromDb,
  listClearanceWorkflows as listClearanceWorkflowsFromDb,
  listDeactivationBlockers as listDeactivationBlockersFromDb,
  listDueDeactivations as listDueDeactivationsFromDb,
  listFnfCases as listFnfCasesFromDb,
  listFnfWorkflows as listFnfWorkflowsFromDb,
  listResignationApprovers as listResignationApproversFromDb,
  listResignationClearance as listResignationClearanceFromDb,
  listResignationHistory as listResignationHistoryFromDb,
  listResignationWorkflows as listResignationWorkflowsFromDb,
  listResignations as listResignationsFromDb,
  listTerminationClearance as listTerminationClearanceFromDb,
  listTerminationHistory as listTerminationHistoryFromDb,
  listTerminations as listTerminationsFromDb,
  type SeparationListFilters,
} from "@hrms/db";
import { requireFeature } from "@/shared/auth";
import { getHrmsDb } from "@/shared/db";

export type {
  ApproverDecision,
  BlacklistRow,
  ClearanceActivity,
  ClearanceListItem,
  DeactivationBlocker,
  DeactivationListItem,
  DeactivationView,
  EmployeeSeparationSnapshot,
  ExitInterviewView,
  FnfListItem,
  FnfView,
  ResignationHistoryRow,
  ResignationListItem,
  SeparationCaseHeader,
  SeparationConfiguration,
  TerminationHistoryRow,
  TerminationListItem,
  WorkflowRow,
} from "@hrms/db";

async function db() {
  await requireFeature("employers");
  return getHrmsDb();
}

export async function listResignations(employerId: number, filters: SeparationListFilters = {}) {
  return listResignationsFromDb(await db(), employerId, filters);
}

export async function listTerminations(employerId: number, filters: SeparationListFilters = {}) {
  return listTerminationsFromDb(await db(), employerId, filters);
}

export async function listClearanceActivities(
  employerId: number,
  filters: SeparationListFilters = {},
) {
  return listClearanceActivitiesFromDb(await db(), employerId, filters);
}

export async function listFnfCases(employerId: number, filters: SeparationListFilters = {}) {
  return listFnfCasesFromDb(await db(), employerId, filters);
}

export async function listDueDeactivations(
  employerId: number,
  filters: SeparationListFilters = {},
) {
  return listDueDeactivationsFromDb(await db(), employerId, filters);
}

export async function getSeparationConfiguration(employerId: number) {
  return getSeparationConfigurationFromDb(await db(), employerId);
}

export async function getResignationCase(employerId: number, resignationDetailId: number) {
  return getResignationCaseFromDb(await db(), employerId, resignationDetailId);
}

export async function getTerminationCase(employerId: number, terminationDetailId: number) {
  return getTerminationCaseFromDb(await db(), employerId, terminationDetailId);
}

export async function listResignationApprovers(resignationDetailId: number) {
  return listResignationApproversFromDb(await db(), resignationDetailId);
}

export async function listResignationWorkflows(resignationDetailId: number) {
  return listResignationWorkflowsFromDb(await db(), resignationDetailId);
}

export async function listClearanceWorkflows(
  activityIds: number[],
  requestType: "ResignationActivity" | "TerminationActivity",
) {
  return listClearanceWorkflowsFromDb(await db(), activityIds, requestType);
}

export async function listFnfWorkflows(fnfIds: number[]) {
  return listFnfWorkflowsFromDb(await db(), fnfIds);
}

export async function listResignationClearance(resignationDetailId: number) {
  return listResignationClearanceFromDb(await db(), resignationDetailId);
}

export async function listTerminationClearance(terminationDetailId: number) {
  return listTerminationClearanceFromDb(await db(), terminationDetailId);
}

export async function getCaseExitInterview(
  employeeId: number,
  caseId: number,
  separationType: string,
) {
  return getCaseExitInterviewFromDb(await db(), employeeId, caseId, separationType);
}

export async function getEmployeeDeactivation(
  employerId: number,
  employeeId: number,
  caseComments: string | null,
  resignationDetailId: number | null,
) {
  return getEmployeeDeactivationFromDb(
    await db(),
    employerId,
    employeeId,
    caseComments,
    resignationDetailId,
  );
}

export async function getCaseFnf(
  employeeId: number,
  resignationDetailId: number | null,
  terminationDetailId: number | null,
) {
  return getCaseFnfFromDb(await db(), employeeId, resignationDetailId, terminationDetailId);
}

export async function getCaseBlacklist(
  employerId: number,
  sourceRecordId: number,
  separationType: string,
) {
  return getCaseBlacklistFromDb(await db(), employerId, sourceRecordId, separationType);
}

export async function listResignationHistory(resignationDetailId: number) {
  return listResignationHistoryFromDb(await db(), resignationDetailId);
}

export async function listTerminationHistory(terminationDetailId: number) {
  return listTerminationHistoryFromDb(await db(), terminationDetailId);
}

export async function listDeactivationBlockers(employeeId: number) {
  return listDeactivationBlockersFromDb(await db(), employeeId);
}

export async function getEmployeeSeparation(employerId: number, employmentNumber: string) {
  return getEmployeeSeparationFromDb(await db(), employerId, employmentNumber);
}
