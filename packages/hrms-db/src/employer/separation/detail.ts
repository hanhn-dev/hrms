import { Prisma } from "../../generated/prisma/client";
import type { HrmsDb } from "../../shared/client";
import { parseEmployerId } from "../../shared/ids";
import { asIso } from "../../shared/iso";
import {
  resignationStage,
  terminationStage,
  SEPARATION_CHILD_CAP,
  type SeparationStage,
} from "./status";

const NAME_SQL = Prisma.sql`LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName)))`;

function asFlag(value: boolean | number | null | undefined): boolean {
  return value === true || value === 1;
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

function parseCaseId(value: number): number | null {
  return Number.isInteger(value) && value > 0 ? value : null;
}

export type SeparationCaseHeader = {
  kind: "resignation" | "termination";
  caseId: number;
  employeeId: number;
  employmentNumber: string;
  fullName: string;
  employeeActive: string | null;
  deactivationDate: string | null;
  infoLastWorkingDate: string | null;
  dateOfTermination: string | null;
  separationType: string | null;
  reason: string | null;
  approveStatus: string | null;
  stage: SeparationStage;
  isClosed: boolean;
  resignationDate: string | null;
  requestedDate: string | null;
  actualDate: string | null;
  lastWorkingDate: string | null;
  noticePeriodDays: number | null;
  noticePeriodShortfall: number | null;
  comments: string | null;
  managerComments: string | null;
  hrComments: string | null;
  pullbackComments: string | null;
  pullbackDate: string | null;
  deactivationComments: string | null;
  raisedByName: string | null;
  evidenceFileName: string | null;
  isExitInterviewDone: boolean;
  exitInterviewDate: string | null;
};

export type ApproverDecision = {
  resignationApproverDetailId: number;
  approverLevel: number;
  employeeId: number;
  approverName: string | null;
  recommendedReleavingDate: string | null;
  noticePeriodShortfall: number | null;
  isReplacementRequired: boolean;
  isRehireEligible: boolean;
  approverComments: string | null;
  hrReason: string | null;
  rehireRemarks: string | null;
  isHrApprovalLevel: boolean;
};

export type WorkflowRow = {
  transId: number;
  requestTransId: number | null;
  requestType: string | null;
  approvalLevel: number | null;
  managerId: number | null;
  managerName: string | null;
  managerActive: string | null;
  approveStatus: string | null;
  isApprove: boolean;
  isDeleted: boolean;
  comments: string | null;
  createdDate: string | null;
  updatedDate: string | null;
};

export type ClearanceActivity = {
  kind: "resignation" | "termination";
  activityDetailId: number;
  activityName: string | null;
  activityDescription: string | null;
  ownerId: number | null;
  ownerName: string | null;
  dueDate: string | null;
  approveStatus: string | null;
  comments: string | null;
  recoveryAmount: number | null;
  isRecovery: boolean;
  onHold: string | null;
  reInitiateReason: string | null;
};

export type ExitInterviewView = {
  schedules: Array<{
    scheduledId: number;
    separationType: string | null;
    submittedDate: string | null;
    submittedDate2: string | null;
    lastModifyDate: string | null;
  }>;
  answers: Array<{
    exitInterviewDetailId: number;
    questionnaireId: number | null;
    enteredText: string | null;
    additionalComments: string | null;
    questionnaireComments: string | null;
    separationType: string | null;
  }>;
  hrComments: Array<{
    exitInterviewCommentId: number;
    comments: string | null;
    isReset: boolean;
    separationType: string | null;
    lastModifyDate: string | null;
  }>;
  outcomes: Array<{
    exitInterviewOutcomeId: number;
    outcomeType: string | null;
    separationReasonName: string | null;
    remark: string | null;
    isSystemAction: boolean;
    actionDate: string | null;
  }>;
};

export type DeactivationView = {
  employeeActive: string | null;
  deactivationDate: string | null;
  infoLastWorkingDate: string | null;
  dateOfTermination: string | null;
  caseComments: string | null;
  details: Array<{
    deactivationDetailId: number;
    separationTypeId: number | null;
    comments: string | null;
    createdDate: string | null;
  }>;
  autoAttempts: Array<{
    employeeAutoDeactivationId: number;
    lastWorkingDate: string | null;
    status: string | null;
    failedReason: string | null;
    createdDate: string | null;
  }>;
  gateLeftovers: Array<{
    resignationDetailId: number | null;
    requestType: string | null;
    employeeName: string | null;
    createdDate: string | null;
    isDeleted: boolean;
  }>;
};

export type FnfView = {
  masters: Array<{
    fnfId: number;
    separationType: string | null;
    fnfStatus: string | null;
    customFnfStatus: string | null;
    lastWorkingDate: string | null;
    payableDays: number | null;
    leaveBalanceAdjustment: number | null;
    daysAdjustment: number | null;
    amountAdjustment: number | null;
    comments: string | null;
    isPullback: boolean;
    resignationDetailId: number | null;
    terminationDetailId: number | null;
  }>;
  snapshots: Array<{
    id: number;
    fnfId: number;
    employmentNumber: string | null;
    unitName: string | null;
    noticePeriodShortfall: number | null;
    finalPayableDays: number | null;
    recoveryFromClearance: number | null;
  }>;
  recoveries: Array<{
    fnfRecoveryId: number;
    fnfId: number;
    recoveryType: string | null;
    eligibilityAmount: number | null;
    recoveryAmount: number | null;
    isWaiveOff: boolean;
    comments: string | null;
  }>;
  leaves: Array<{
    fnfLeaveId: number;
    fnfId: number;
    leaveCode: string | null;
    leaveName: string | null;
    balance: number | null;
    adjustment: number | null;
    encashment: number | null;
    recovery: number | null;
  }>;
  payableDays: Array<{
    fnfPayableDaysId: number;
    fnfId: number;
    lastWorkingMonthDays: number | null;
    lopDays: number | null;
    payableDays: number | null;
    overtimeDays: number | null;
  }>;
};

export type BlacklistRow = {
  blacklistId: number;
  reasonText: string | null;
  additionalDetails: string | null;
  originatedFrom: string | null;
  separationType: string | null;
  status: string | null;
  blacklistedOn: string | null;
  removedComments: string | null;
  removedOn: string | null;
  isActive: boolean;
};

export type ResignationHistoryRow = {
  resignationDetailHistoryId: number;
  action: string | null;
  terminationDate: string | null;
  retirementDate: string | null;
  actualReleavingDate: string | null;
  contractEndDate: string | null;
  hrComments: string | null;
  historyCreatedOn: string | null;
};

export type TerminationHistoryRow = {
  terminationDetailHistoryId: number;
  approveStatus: string | null;
  lastWorkingDate: string | null;
  hrComments: string | null;
  pullbackComments: string | null;
  isClosed: boolean;
  lastModifyDate: string | null;
  createdDate: string | null;
};

export type SeparationConfiguration = {
  rows: Array<{
    configurationId: number;
    configurationType: string | null;
    isActive: boolean;
    isDeleted: boolean;
    enableBackdatedResignation: boolean;
    enableCurrentDate: boolean;
    enableAutoApproval: boolean;
    autoApproveReject: string | null;
    autoApprovalRejectionInDays: number | null;
    enableLastWorkingDate: boolean;
    clearanceApproverMapping: string | null;
    enableAutoDeactivationOnResignation: boolean;
    enableAutoDeactivationOnTermination: boolean;
    exitInterviewInititationType: string | null;
    leavesAllowedDuringNotice: string | null;
  }>;
  autoInterview: Array<{
    setupAutoExitInterviewId: number;
    noOfDays: number | null;
    isActive: boolean;
    effectiveFrom: string | null;
    exitInterviewConductOn: string | null;
    sendEmailForExitInterviewForm: boolean;
  }>;
};

export async function getResignationCase(
  db: HrmsDb,
  employerId: number,
  resignationDetailId: number,
): Promise<SeparationCaseHeader | null> {
  const tenantId = parseEmployerId(employerId);
  const caseId = parseCaseId(resignationDetailId);
  if (caseId == null) return null;
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (1)
        RD.ResignationDetailId,
        RD.EmployeeId,
        COALESCE(EmployeeInfo.EmploymentNumber, RD.EmploymentNumber) AS EmploymentNumber,
        ${NAME_SQL} AS FullName,
        Employee.IsActive,
        Employee.DeactivationDate,
        EmployeeInfo.LastWorkingDate AS InfoLastWorkingDate,
        EmployeeInfo.DOT,
        ST.SeparationTypeDescription,
        Reason.ResignationDescription,
        RD.ApproveStatus,
        RD.IsResignationClose,
        RD.ResignationDate,
        RD.RequestedReleavingDate,
        RD.ActualReleavingDate,
        RD.LastWorkingDate,
        RD.NoticePeriodDays,
        RD.NoticePeriodShortfall,
        RD.Comments,
        RD.ManagerComments,
        RD.HRComments,
        RD.pullbackcomments,
        RD.pullbackdate,
        RD.DeactivationComments,
        RD.EvidenceDocument,
        RD.IsExitInterviewDone,
        RD.Exitinterviewdate,
        LTRIM(RTRIM(CONCAT_WS(' ', RaisedBy.FName, RaisedBy.MiddleName, RaisedBy.LName))) AS RaisedByName
    FROM dbo.TResignationDetails AS RD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = RD.EmployeeId
    LEFT JOIN dbo.TSeparationType AS ST
        ON ST.SeparationTypeId = RD.SeparationTypeId
    LEFT JOIN dbo.TResignation AS Reason
        ON Reason.ResignationId = RD.ResignationId
    LEFT JOIN dbo.TEmployee AS RaisedBy
        ON RaisedBy.EmployeeId = RD.ResignationRaisedBy
    WHERE RD.ResignationDetailId = ${caseId}
        AND Employee.Employerid = ${tenantId}
  `;
  const row = rows[0];
  if (!row) return null;
  const lastWorkingDate = asIso(row.LastWorkingDate);
  const isClosed = asFlag(row.IsResignationClose as boolean | number | null);
  return {
    kind: "resignation",
    caseId: Number(row.ResignationDetailId),
    employeeId: Number(row.EmployeeId),
    employmentNumber: asText(row.EmploymentNumber) ?? "",
    fullName: asText(row.FullName) ?? "",
    employeeActive: asText(row.IsActive),
    deactivationDate: asIso(row.DeactivationDate),
    infoLastWorkingDate: asIso(row.InfoLastWorkingDate),
    dateOfTermination: asIso(row.DOT),
    separationType: asText(row.SeparationTypeDescription),
    reason: asText(row.ResignationDescription),
    approveStatus: asText(row.ApproveStatus),
    stage: resignationStage({
      approveStatus: asText(row.ApproveStatus),
      isClosed,
      lastWorkingDate,
      employeeActive: asText(row.IsActive),
    }),
    isClosed,
    resignationDate: asIso(row.ResignationDate),
    requestedDate: asIso(row.RequestedReleavingDate),
    actualDate: asIso(row.ActualReleavingDate),
    lastWorkingDate,
    noticePeriodDays: asNumber(row.NoticePeriodDays),
    noticePeriodShortfall: asNumber(row.NoticePeriodShortfall),
    comments: asText(row.Comments),
    managerComments: asText(row.ManagerComments),
    hrComments: asText(row.HRComments),
    pullbackComments: asText(row.pullbackcomments),
    pullbackDate: asIso(row.pullbackdate),
    deactivationComments: asText(row.DeactivationComments),
    raisedByName: asText(row.RaisedByName),
    evidenceFileName: asText(row.EvidenceDocument),
    isExitInterviewDone: asFlag(row.IsExitInterviewDone as boolean | number | null),
    exitInterviewDate: asIso(row.Exitinterviewdate),
  };
}

export async function getTerminationCase(
  db: HrmsDb,
  employerId: number,
  terminationDetailId: number,
): Promise<SeparationCaseHeader | null> {
  const tenantId = parseEmployerId(employerId);
  const caseId = parseCaseId(terminationDetailId);
  if (caseId == null) return null;
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (1)
        TD.TerminationDetailId,
        TD.EmployeeId,
        EmployeeInfo.EmploymentNumber,
        ${NAME_SQL} AS FullName,
        Employee.IsActive,
        Employee.DeactivationDate,
        EmployeeInfo.LastWorkingDate AS InfoLastWorkingDate,
        EmployeeInfo.DOT,
        ST.SeparationTypeDescription,
        Reason.TerminationReason,
        TD.ApproveStatus,
        TD.IsTerminationClose,
        TD.CreatedDate,
        TD.RequestedLastWorkingDate,
        TD.LastWorkingDate,
        TD.NoticePeriodDays,
        TD.HRComments,
        TD.PullbackComments,
        TD.pullbackdate,
        TD.DeactivationComments,
        TD.EvidenceDocument,
        TD.IsExitInterviewDone,
        TD.Exitinterviewdate,
        LTRIM(RTRIM(CONCAT_WS(' ', RaisedBy.FName, RaisedBy.MiddleName, RaisedBy.LName))) AS RaisedByName
    FROM dbo.TTerminationDetail AS TD
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = TD.EmployeeId
    LEFT JOIN dbo.TSeparationType AS ST
        ON ST.SeparationTypeId = TD.SeparationTypeId
    LEFT JOIN dbo.TTerminationReason AS Reason
        ON Reason.TerminationReasonID = TD.TerminationReasonID
    LEFT JOIN dbo.TEmployee AS RaisedBy
        ON RaisedBy.EmployeeId = TD.CreatedBy
    WHERE TD.TerminationDetailId = ${caseId}
        AND Employee.Employerid = ${tenantId}
  `;
  const row = rows[0];
  if (!row) return null;
  const lastWorkingDate = asIso(row.LastWorkingDate);
  const isClosed = asFlag(row.IsTerminationClose as boolean | number | null);
  return {
    kind: "termination",
    caseId: Number(row.TerminationDetailId),
    employeeId: Number(row.EmployeeId),
    employmentNumber: asText(row.EmploymentNumber) ?? "",
    fullName: asText(row.FullName) ?? "",
    employeeActive: asText(row.IsActive),
    deactivationDate: asIso(row.DeactivationDate),
    infoLastWorkingDate: asIso(row.InfoLastWorkingDate),
    dateOfTermination: asIso(row.DOT),
    separationType: asText(row.SeparationTypeDescription),
    reason: asText(row.TerminationReason),
    approveStatus: asText(row.ApproveStatus),
    stage: terminationStage({
      approveStatus: asText(row.ApproveStatus),
      isClosed,
      lastWorkingDate,
      employeeActive: asText(row.IsActive),
    }),
    isClosed,
    resignationDate: asIso(row.CreatedDate),
    requestedDate: asIso(row.RequestedLastWorkingDate),
    actualDate: null,
    lastWorkingDate,
    noticePeriodDays: asNumber(row.NoticePeriodDays),
    noticePeriodShortfall: null,
    comments: null,
    managerComments: null,
    hrComments: asText(row.HRComments),
    pullbackComments: asText(row.PullbackComments),
    pullbackDate: asIso(row.pullbackdate),
    deactivationComments: asText(row.DeactivationComments),
    raisedByName: asText(row.RaisedByName),
    evidenceFileName: asText(row.EvidenceDocument),
    isExitInterviewDone: asFlag(row.IsExitInterviewDone as boolean | number | null),
    exitInterviewDate: asIso(row.Exitinterviewdate),
  };
}

export async function listResignationApprovers(
  db: HrmsDb,
  resignationDetailId: number,
): Promise<ApproverDecision[]> {
  const caseId = parseCaseId(resignationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Approver.ResignationApproverDetailId,
        Approver.ApproverLevel,
        Approver.EmployeeId,
        LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName))) AS ApproverName,
        Approver.RecommendedReleavingDate,
        Approver.NoticePeriodShortfall,
        Approver.IsReplacementRequired,
        Approver.IsRehireEligible,
        Approver.ApproverComments,
        Approver.HRReason,
        Approver.RehireRemarks,
        Approver.IsHRApprovalLevel
    FROM dbo.TResignationApproverDetails AS Approver
    LEFT JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = Approver.CreatedBy
    WHERE Approver.ResignationDetailId = ${caseId}
    ORDER BY Approver.ApproverLevel, Approver.ResignationApproverDetailId
  `;
  return rows.map((row) => ({
    resignationApproverDetailId: Number(row.ResignationApproverDetailId),
    approverLevel: Number(row.ApproverLevel),
    employeeId: Number(row.EmployeeId),
    approverName: asText(row.ApproverName),
    recommendedReleavingDate: asIso(row.RecommendedReleavingDate),
    noticePeriodShortfall: asNumber(row.NoticePeriodShortfall),
    isReplacementRequired: asFlag(row.IsReplacementRequired as boolean | number | null),
    isRehireEligible: asFlag(row.IsRehireEligible as boolean | number | null),
    approverComments: asText(row.ApproverComments),
    hrReason: asText(row.HRReason),
    rehireRemarks: asText(row.RehireRemarks),
    isHrApprovalLevel: asFlag(row.IsHRApprovalLevel as boolean | number | null),
  }));
}

function mapWorkflow(row: Record<string, unknown>): WorkflowRow {
  return {
    transId: Number(row.Transid),
    requestTransId: asNumber(row.RequestTransid),
    requestType: asText(row.RequestType),
    approvalLevel: asNumber(row.ApprovalLevel),
    managerId: asNumber(row.ManagerId),
    managerName: asText(row.ManagerName),
    managerActive: asText(row.ManagerActive),
    approveStatus: asText(row.ApproveStatus),
    isApprove: asFlag(row.IsApprove as boolean | number | null),
    isDeleted: asFlag(row.IsDeleted as boolean | number | null),
    comments: asText(row.Comments),
    createdDate: asIso(row.CreatedDate),
    updatedDate: asIso(row.UpdatedDate),
  };
}

export async function listResignationWorkflows(
  db: HrmsDb,
  resignationDetailId: number,
): Promise<WorkflowRow[]> {
  const caseId = parseCaseId(resignationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Workflow.Transid,
        Workflow.RequestTransid,
        Workflow.RequestType,
        Workflow.ApprovalLevel,
        Workflow.ManagerId,
        LTRIM(RTRIM(CONCAT_WS(' ', Manager.FName, Manager.MiddleName, Manager.LName))) AS ManagerName,
        Manager.IsActive AS ManagerActive,
        Workflow.ApproveStatus,
        Workflow.IsApprove,
        Workflow.IsDeleted,
        Workflow.Comments,
        Workflow.CreatedDate,
        Workflow.UpdatedDate
    FROM dbo.TRequestWorkflows AS Workflow
    LEFT JOIN dbo.TEmployee AS Manager
        ON Manager.EmployeeId = Workflow.ManagerId
    WHERE Workflow.RequestType IN ('ResignationDetails', 'ResignationPullback')
        AND Workflow.RequestTransid = ${caseId}
    ORDER BY Workflow.Transid
  `;
  return rows.map(mapWorkflow);
}

export async function listClearanceWorkflows(
  db: HrmsDb,
  activityIds: number[],
  requestType: "ResignationActivity" | "TerminationActivity",
): Promise<WorkflowRow[]> {
  const ids = activityIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, SEPARATION_CHILD_CAP);
  if (ids.length === 0) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Workflow.Transid,
        Workflow.RequestTransid,
        Workflow.RequestType,
        Workflow.ApprovalLevel,
        Workflow.ManagerId,
        LTRIM(RTRIM(CONCAT_WS(' ', Manager.FName, Manager.MiddleName, Manager.LName))) AS ManagerName,
        Manager.IsActive AS ManagerActive,
        Workflow.ApproveStatus,
        Workflow.IsApprove,
        Workflow.IsDeleted,
        Workflow.Comments,
        Workflow.CreatedDate,
        Workflow.UpdatedDate
    FROM dbo.TRequestWorkflows AS Workflow
    LEFT JOIN dbo.TEmployee AS Manager
        ON Manager.EmployeeId = Workflow.ManagerId
    WHERE Workflow.RequestType = ${requestType}
        AND Workflow.RequestTransid IN (${Prisma.join(ids)})
    ORDER BY Workflow.Transid
  `;
  return rows.map(mapWorkflow);
}

export async function listFnfWorkflows(
  db: HrmsDb,
  fnfIds: number[],
): Promise<WorkflowRow[]> {
  const ids = fnfIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, SEPARATION_CHILD_CAP);
  if (ids.length === 0) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Workflow.Transid,
        Workflow.RequestTransid,
        Workflow.RequestType,
        Workflow.ApprovalLevel,
        Workflow.ManagerId,
        LTRIM(RTRIM(CONCAT_WS(' ', Manager.FName, Manager.MiddleName, Manager.LName))) AS ManagerName,
        Manager.IsActive AS ManagerActive,
        Workflow.ApproveStatus,
        Workflow.IsApprove,
        Workflow.IsDeleted,
        Workflow.Comments,
        Workflow.CreatedDate,
        Workflow.UpdatedDate
    FROM dbo.TRequestWorkflows AS Workflow
    LEFT JOIN dbo.TEmployee AS Manager
        ON Manager.EmployeeId = Workflow.ManagerId
    WHERE Workflow.RequestType = 'EmployeeF&F'
        AND Workflow.RequestTransid IN (${Prisma.join(ids)})
    ORDER BY Workflow.Transid
  `;
  return rows.map(mapWorkflow);
}

export async function listResignationClearance(
  db: HrmsDb,
  resignationDetailId: number,
): Promise<ClearanceActivity[]> {
  const caseId = parseCaseId(resignationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Activity.ActivityDetailId,
        Master.ActivityName,
        Activity.ActivityDescription,
        Activity.ActivityOwner,
        LTRIM(RTRIM(CONCAT_WS(' ', Owner.FName, Owner.MiddleName, Owner.LName))) AS OwnerName,
        Activity.DueDate,
        Activity.ApproveStatus,
        Activity.Comments,
        Activity.RecoveryAmount,
        Activity.IsRecovery,
        Activity.ActivityOnHold,
        Activity.ReInitiateReason
    FROM dbo.TActivityDetails AS Activity
    LEFT JOIN dbo.TActivityMaster AS Master
        ON Master.ActivityID = Activity.ActivityID
    LEFT JOIN dbo.TEmployee AS Owner
        ON Owner.EmployeeId = Activity.ActivityOwner
    WHERE Activity.ResignationDetailid = ${caseId}
    ORDER BY Activity.ActivityDetailId
  `;
  return rows.map((row) => ({
    kind: "resignation" as const,
    activityDetailId: Number(row.ActivityDetailId),
    activityName: asText(row.ActivityName),
    activityDescription: asText(row.ActivityDescription),
    ownerId: asNumber(row.ActivityOwner),
    ownerName: asText(row.OwnerName),
    dueDate: asIso(row.DueDate),
    approveStatus: asText(row.ApproveStatus),
    comments: asText(row.Comments),
    recoveryAmount: asNumber(row.RecoveryAmount),
    isRecovery: asFlag(row.IsRecovery as boolean | number | null),
    onHold: asText(row.ActivityOnHold),
    reInitiateReason: asText(row.ReInitiateReason),
  }));
}

export async function listTerminationClearance(
  db: HrmsDb,
  terminationDetailId: number,
): Promise<ClearanceActivity[]> {
  const caseId = parseCaseId(terminationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        Activity.ActivityDetailId,
        Master.ActivityName,
        Activity.ActivityDescription,
        Activity.ActivityOwner,
        LTRIM(RTRIM(CONCAT_WS(' ', Owner.FName, Owner.MiddleName, Owner.LName))) AS OwnerName,
        Activity.DueDate,
        Activity.ApproveStatus,
        Activity.Comments,
        Activity.RecoveryAmount,
        Activity.IsRecovery,
        Activity.ActivityOnHold,
        Activity.ReInitiateReason
    FROM dbo.TTerminationActivityDetails AS Activity
    LEFT JOIN dbo.TActivityMaster AS Master
        ON Master.ActivityID = Activity.ActivityID
    LEFT JOIN dbo.TEmployee AS Owner
        ON Owner.EmployeeId = Activity.ActivityOwner
    WHERE Activity.TerminationDetailId = ${caseId}
    ORDER BY Activity.ActivityDetailId
  `;
  return rows.map((row) => ({
    kind: "termination" as const,
    activityDetailId: Number(row.ActivityDetailId),
    activityName: asText(row.ActivityName),
    activityDescription: asText(row.ActivityDescription),
    ownerId: asNumber(row.ActivityOwner),
    ownerName: asText(row.OwnerName),
    dueDate: asIso(row.DueDate),
    approveStatus: asText(row.ApproveStatus),
    comments: asText(row.Comments),
    recoveryAmount: asNumber(row.RecoveryAmount),
    isRecovery: asFlag(row.IsRecovery as boolean | number | null),
    onHold: asText(row.ActivityOnHold),
    reInitiateReason: asText(row.ReInitiateReason),
  }));
}

export async function getCaseExitInterview(
  db: HrmsDb,
  employeeId: number,
  caseId: number,
  separationType: string,
): Promise<ExitInterviewView> {
  if (!Number.isInteger(employeeId) || employeeId <= 0 || parseCaseId(caseId) == null) {
    return { schedules: [], answers: [], hrComments: [], outcomes: [] };
  }
  const type = separationType.trim();
  const schedules = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        ScheduledId, SeparationType, ExitInterviewSubmittedDate, ExitInterviewSubmittedDate2, LastModifyDate
    FROM dbo.TScheduleInterview
    WHERE EmployeeId = ${employeeId}
        AND Resignationdetailid = ${caseId}
        AND (
            SeparationType = ${type}
            OR SeparationType IS NULL
        )
    ORDER BY ScheduledId DESC
  `;
  const answers = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        ExitInterviewDetailId, QuestionnaireId, EnteredText, AdditionalComments, QuestionnaireComments, SeparationType
    FROM dbo.TEmployeeExitInterviewDetails
    WHERE EmployeeId = ${employeeId}
        AND ObjectId = ${caseId}
        AND (
            SeparationType = ${type}
            OR SeparationType IS NULL
        )
    ORDER BY ExitInterviewDetailId
  `;
  const hrComments = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        ExitInterviewCommentId, Comments, IsReset, SeparationType, LastModifyDate
    FROM dbo.TExitInterviewHRComments
    WHERE EmployeeId = ${employeeId}
        AND ObjectId = ${caseId}
        AND (
            SeparationType = ${type}
            OR SeparationType IS NULL
        )
    ORDER BY ExitInterviewCommentId
  `;
  const outcomes = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        ExitInterviewOutcomeId, OutcomeType, SeparationReasonName, Remark, IsSystemAction, ActionDate
    FROM dbo.TSEP_ExitInterviewOutcome
    WHERE EmployeeId = ${employeeId}
        AND SeparationDetailId = ${caseId}
        AND (
            SeparationType = ${type}
            OR SeparationType IS NULL
        )
    ORDER BY ExitInterviewOutcomeId DESC
  `;
  return {
    schedules: schedules.map((row) => ({
      scheduledId: Number(row.ScheduledId),
      separationType: asText(row.SeparationType),
      submittedDate: asIso(row.ExitInterviewSubmittedDate),
      submittedDate2: asIso(row.ExitInterviewSubmittedDate2),
      lastModifyDate: asIso(row.LastModifyDate),
    })),
    answers: answers.map((row) => ({
      exitInterviewDetailId: Number(row.ExitInterviewDetailId),
      questionnaireId: asNumber(row.QuestionnaireId),
      enteredText: asText(row.EnteredText),
      additionalComments: asText(row.AdditionalComments),
      questionnaireComments: asText(row.QuestionnaireComments),
      separationType: asText(row.SeparationType),
    })),
    hrComments: hrComments.map((row) => ({
      exitInterviewCommentId: Number(row.ExitInterviewCommentId),
      comments: asText(row.Comments),
      isReset: asFlag(row.IsReset as boolean | number | null),
      separationType: asText(row.SeparationType),
      lastModifyDate: asIso(row.LastModifyDate),
    })),
    outcomes: outcomes.map((row) => ({
      exitInterviewOutcomeId: Number(row.ExitInterviewOutcomeId),
      outcomeType: asText(row.OutcomeType),
      separationReasonName: asText(row.SeparationReasonName),
      remark: asText(row.Remark),
      isSystemAction: asFlag(row.IsSystemAction as boolean | number | null),
      actionDate: asIso(row.ActionDate),
    })),
  };
}

export async function getEmployeeDeactivation(
  db: HrmsDb,
  employerId: number,
  employeeId: number,
  caseComments: string | null,
  resignationDetailId: number | null,
): Promise<DeactivationView> {
  const tenantId = parseEmployerId(employerId);
  const person = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (1)
        Employee.IsActive,
        Employee.DeactivationDate,
        EmployeeInfo.LastWorkingDate,
        EmployeeInfo.DOT
    FROM dbo.TEmployee AS Employee
    LEFT JOIN dbo.TEmployeeInfo AS EmployeeInfo
        ON EmployeeInfo.EmployeeId = Employee.EmployeeId
    WHERE Employee.EmployeeId = ${employeeId}
        AND Employee.Employerid = ${tenantId}
  `;
  const details = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        DeactivationDetailId, SeparationTypeId, DeactivationComments, CreatedDate
    FROM dbo.tDeactivationDetails
    WHERE EmployeeId = ${employeeId}
        AND (EmployerId = ${tenantId} OR EmployerId IS NULL)
    ORDER BY DeactivationDetailId DESC
  `;
  const autoAttempts = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        EmployeeAutoDeactivationId, LastWorkingDate, DeactivationStatus, DeactivationFailedReason, CreatedDate
    FROM dbo.tEmployeeAutoDeactivationDetails
    WHERE EmployeeId = ${employeeId}
    ORDER BY CreatedDate DESC
  `;
  const leftovers =
    resignationDetailId == null
      ? []
      : await db.$queryRaw<Array<Record<string, unknown>>>`
          SELECT TOP (${SEPARATION_CHILD_CAP})
              ResignationDetailId, RequestType, EmployeeName, CreatedDate, IsDeleted
          FROM dbo.TDeactivationResult_Intermidate
          WHERE ResignationDetailId = ${resignationDetailId}
          ORDER BY CreatedDate DESC
        `;
  const row = person[0];
  return {
    employeeActive: asText(row?.IsActive),
    deactivationDate: asIso(row?.DeactivationDate),
    infoLastWorkingDate: asIso(row?.LastWorkingDate),
    dateOfTermination: asIso(row?.DOT),
    caseComments,
    details: details.map((item) => ({
      deactivationDetailId: Number(item.DeactivationDetailId),
      separationTypeId: asNumber(item.SeparationTypeId),
      comments: asText(item.DeactivationComments),
      createdDate: asIso(item.CreatedDate),
    })),
    autoAttempts: autoAttempts.map((item) => ({
      employeeAutoDeactivationId: Number(item.EmployeeAutoDeactivationId),
      lastWorkingDate: asIso(item.LastWorkingDate),
      status: asText(item.DeactivationStatus),
      failedReason: asText(item.DeactivationFailedReason),
      createdDate: asIso(item.CreatedDate),
    })),
    gateLeftovers: leftovers.map((item) => ({
      resignationDetailId: asNumber(item.ResignationDetailId),
      requestType: asText(item.RequestType),
      employeeName: asText(item.EmployeeName),
      createdDate: asIso(item.CreatedDate),
      isDeleted: asFlag(item.IsDeleted as boolean | number | null),
    })),
  };
}

async function safeRows(
  query: () => Promise<Array<Record<string, unknown>>>,
): Promise<Array<Record<string, unknown>>> {
  try {
    return await query();
  } catch {
    return [];
  }
}

export async function getCaseFnf(
  db: HrmsDb,
  employeeId: number,
  resignationDetailId: number | null,
  terminationDetailId: number | null,
): Promise<FnfView> {
  const masters = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        FNFId, SeparationType, FNFStatus, CustomFNFStatus, LastWorkingDate, PayableDays,
        LeaveBalanceAdjustment, DaysAdjustment, AmountAdjustment, Comments, IsPullback,
        ResignationDetailId, TerminationDetailId
    FROM dbo.TEmployeeFNFMaster
    WHERE EmployeeID = ${employeeId}
        AND (
            (${resignationDetailId} IS NOT NULL AND ResignationDetailId = ${resignationDetailId})
            OR (${terminationDetailId} IS NOT NULL AND TerminationDetailId = ${terminationDetailId})
        )
    ORDER BY FNFId DESC
  `;
  const ids = masters.map((row) => Number(row.FNFId)).filter((id) => id > 0);
  const snapshots =
    ids.length === 0
      ? []
      : await db.$queryRaw<Array<Record<string, unknown>>>`
          SELECT TOP (${SEPARATION_CHILD_CAP})
              Id, FNFId, EmploymentNumber, UnitName, NoticePeriodShortfall, FinalPayableDays, RecoveryFromClearnance
          FROM dbo.TEmployeeFNFMasterData
          WHERE FNFId IN (${Prisma.join(ids)})
          ORDER BY Id DESC
        `;
  const recoveries =
    ids.length === 0
      ? []
      : await safeRows(
          () => db.$queryRaw<Array<Record<string, unknown>>>`
            SELECT TOP (${SEPARATION_CHILD_CAP})
                FNFRecoveryId, FNFId, RecoveryType, EligibilityAmount, RecoveryAmount, IsWaiveOff, Comments
            FROM dbo.TEmployeeFNFRecovery
            WHERE FNFId IN (${Prisma.join(ids)})
            ORDER BY FNFRecoveryId
          `,
        );
  const leaves =
    ids.length === 0
      ? []
      : await safeRows(
          () => db.$queryRaw<Array<Record<string, unknown>>>`
            SELECT TOP (${SEPARATION_CHILD_CAP})
                FNFLeaveId, FNFId, LeaveCode, LeaveName, Balance, Adjustment, Encashment, Recovery
            FROM dbo.TEmployeeFNFLeave
            WHERE FNFId IN (${Prisma.join(ids)})
            ORDER BY FNFLeaveId
          `,
        );
  const payableDays =
    ids.length === 0
      ? []
      : await safeRows(
          () => db.$queryRaw<Array<Record<string, unknown>>>`
            SELECT TOP (${SEPARATION_CHILD_CAP})
                FNFPayableDaysId, FNFId, LastWorkingMonthDays, LOPDays, PayableDays, OvertimeDays
            FROM dbo.TEmployeeFNFPayableDays
            WHERE FNFId IN (${Prisma.join(ids)})
            ORDER BY FNFPayableDaysId
          `,
        );
  return {
    masters: masters.map((row) => ({
      fnfId: Number(row.FNFId),
      separationType: asText(row.SeparationType),
      fnfStatus: asText(row.FNFStatus),
      customFnfStatus: asText(row.CustomFNFStatus),
      lastWorkingDate: asIso(row.LastWorkingDate),
      payableDays: asNumber(row.PayableDays),
      leaveBalanceAdjustment: asNumber(row.LeaveBalanceAdjustment),
      daysAdjustment: asNumber(row.DaysAdjustment),
      amountAdjustment: asNumber(row.AmountAdjustment),
      comments: asText(row.Comments),
      isPullback: asFlag(row.IsPullback as boolean | number | null),
      resignationDetailId: asNumber(row.ResignationDetailId),
      terminationDetailId: asNumber(row.TerminationDetailId),
    })),
    snapshots: snapshots.map((row) => ({
      id: Number(row.Id),
      fnfId: Number(row.FNFId),
      employmentNumber: asText(row.EmploymentNumber),
      unitName: asText(row.UnitName),
      noticePeriodShortfall: asNumber(row.NoticePeriodShortfall),
      finalPayableDays: asNumber(row.FinalPayableDays),
      recoveryFromClearance: asNumber(row.RecoveryFromClearnance),
    })),
    recoveries: recoveries.map((row) => ({
      fnfRecoveryId: Number(row.FNFRecoveryId),
      fnfId: Number(row.FNFId),
      recoveryType: asText(row.RecoveryType),
      eligibilityAmount: asNumber(row.EligibilityAmount),
      recoveryAmount: asNumber(row.RecoveryAmount),
      isWaiveOff: asFlag(row.IsWaiveOff as boolean | number | null),
      comments: asText(row.Comments),
    })),
    leaves: leaves.map((row) => ({
      fnfLeaveId: Number(row.FNFLeaveId),
      fnfId: Number(row.FNFId),
      leaveCode: asText(row.LeaveCode),
      leaveName: asText(row.LeaveName),
      balance: asNumber(row.Balance),
      adjustment: asNumber(row.Adjustment),
      encashment: asNumber(row.Encashment),
      recovery: asNumber(row.Recovery),
    })),
    payableDays: payableDays.map((row) => ({
      fnfPayableDaysId: Number(row.FNFPayableDaysId),
      fnfId: Number(row.FNFId),
      lastWorkingMonthDays: asNumber(row.LastWorkingMonthDays),
      lopDays: asNumber(row.LOPDays),
      payableDays: asNumber(row.PayableDays),
      overtimeDays: asNumber(row.OvertimeDays),
    })),
  };
}

export async function getCaseBlacklist(
  db: HrmsDb,
  employerId: number,
  sourceRecordId: number,
  separationType: string,
): Promise<BlacklistRow[]> {
  const tenantId = parseEmployerId(employerId);
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        BlacklistId, BlacklistReasonText, AdditionalDetails, OriginatedFrom, SeparationType,
        BlacklistStatus, BlacklistedOn, RemovedComments, RemovedOn, IsActive
    FROM dbo.TEmployeeBlacklist
    WHERE EmployerId = ${tenantId}
        AND SourceRecordId = ${sourceRecordId}
        AND (
            SeparationType = ${separationType}
            OR SeparationType IS NULL
        )
    ORDER BY BlacklistId DESC
  `;
  return rows.map((row) => ({
    blacklistId: Number(row.BlacklistId),
    reasonText: asText(row.BlacklistReasonText),
    additionalDetails: asText(row.AdditionalDetails),
    originatedFrom: asText(row.OriginatedFrom),
    separationType: asText(row.SeparationType),
    status: asText(row.BlacklistStatus),
    blacklistedOn: asIso(row.BlacklistedOn),
    removedComments: asText(row.RemovedComments),
    removedOn: asIso(row.RemovedOn),
    isActive: asFlag(row.IsActive as boolean | number | null),
  }));
}

export async function listResignationHistory(
  db: HrmsDb,
  resignationDetailId: number,
): Promise<ResignationHistoryRow[]> {
  const caseId = parseCaseId(resignationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        ResignationDetailHistoryId, Action, TerminationDate, RetirementDate, ActualReleavingDate,
        ContractEndDate, HRComments, HistoryCreatedOn
    FROM dbo.TResignationDetails_History
    WHERE ResignationDetailId = ${caseId}
    ORDER BY ResignationDetailHistoryId DESC
  `;
  return rows.map((row) => ({
    resignationDetailHistoryId: Number(row.ResignationDetailHistoryId),
    action: asText(row.Action),
    terminationDate: asIso(row.TerminationDate),
    retirementDate: asIso(row.RetirementDate),
    actualReleavingDate: asIso(row.ActualReleavingDate),
    contractEndDate: asIso(row.ContractEndDate),
    hrComments: asText(row.HRComments),
    historyCreatedOn: asIso(row.HistoryCreatedOn),
  }));
}

export async function listTerminationHistory(
  db: HrmsDb,
  terminationDetailId: number,
): Promise<TerminationHistoryRow[]> {
  const caseId = parseCaseId(terminationDetailId);
  if (caseId == null) return [];
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        TerminationDetailHistoryId, ApproveStatus, LastWorkingDate, HRComments, PullbackComments,
        IsTerminationClose, LastModifyDate, CreatedDate
    FROM dbo.TTerminationDetailHistory
    WHERE TerminationDetailId = ${caseId}
    ORDER BY TerminationDetailHistoryId DESC
  `;
  return rows.map((row) => ({
    terminationDetailHistoryId: Number(row.TerminationDetailHistoryId),
    approveStatus: asText(row.ApproveStatus),
    lastWorkingDate: asIso(row.LastWorkingDate),
    hrComments: asText(row.HRComments),
    pullbackComments: asText(row.PullbackComments),
    isClosed: asFlag(row.IsTerminationClose as boolean | number | null),
    lastModifyDate: asIso(row.LastModifyDate),
    createdDate: asIso(row.CreatedDate),
  }));
}

export async function getSeparationConfiguration(
  db: HrmsDb,
  employerId: number,
): Promise<SeparationConfiguration> {
  const tenantId = parseEmployerId(employerId);
  const rows = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT
        ConfigurationId, ConfigurationType, IsActive, IsDeleted, EnableBackdatedResignation,
        EnableCurrentDate, EnableAutoApproval, AutoApproveReject, AutoApprovalRejectionInDays,
        EnableLastWorkingDate, ClearanceApproverMapping, EnableAutoDeactivationOnResignation,
        EnableAutoDeactivationOnTermination, ExitInterviewInititationType, LeavesAllowedDuringNotice
    FROM dbo.TResignationConfigurationData
    WHERE EmployerId = ${tenantId}
    ORDER BY ConfigurationType, ConfigurationId
  `;
  const autoInterview = await db.$queryRaw<Array<Record<string, unknown>>>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        SetupAutoExitInterviewId, NoOfDays, IsActive, EffectiveFrom, ExitInterviewConductOn,
        SendEmailForExitInterviewForm
    FROM dbo.TSEP_SetupAutoExitInterview
    WHERE Employerid = ${tenantId}
    ORDER BY SetupAutoExitInterviewId DESC
  `;
  return {
    rows: rows.map((row) => ({
      configurationId: Number(row.ConfigurationId),
      configurationType: asText(row.ConfigurationType),
      isActive: asFlag(row.IsActive as boolean | number | null),
      isDeleted: asFlag(row.IsDeleted as boolean | number | null),
      enableBackdatedResignation: asFlag(row.EnableBackdatedResignation as boolean | number | null),
      enableCurrentDate: asFlag(row.EnableCurrentDate as boolean | number | null),
      enableAutoApproval: asFlag(row.EnableAutoApproval as boolean | number | null),
      autoApproveReject: asText(row.AutoApproveReject),
      autoApprovalRejectionInDays: asNumber(row.AutoApprovalRejectionInDays),
      enableLastWorkingDate: asFlag(row.EnableLastWorkingDate as boolean | number | null),
      clearanceApproverMapping: asText(row.ClearanceApproverMapping),
      enableAutoDeactivationOnResignation: asFlag(
        row.EnableAutoDeactivationOnResignation as boolean | number | null,
      ),
      enableAutoDeactivationOnTermination: asFlag(
        row.EnableAutoDeactivationOnTermination as boolean | number | null,
      ),
      exitInterviewInititationType: asText(row.ExitInterviewInititationType),
      leavesAllowedDuringNotice: asText(row.LeavesAllowedDuringNotice),
    })),
    autoInterview: autoInterview.map((row) => ({
      setupAutoExitInterviewId: Number(row.SetupAutoExitInterviewId),
      noOfDays: asNumber(row.NoOfDays),
      isActive: asFlag(row.IsActive as boolean | number | null),
      effectiveFrom: asIso(row.EffectiveFrom),
      exitInterviewConductOn: asText(row.ExitInterviewConductOn),
      sendEmailForExitInterviewForm: asFlag(
        row.SendEmailForExitInterviewForm as boolean | number | null,
      ),
    })),
  };
}
