import { captureQueryScript } from "@hrms/db";
import { Alert, Card, Descriptions } from "antd";
import {
  ClearanceDetailTable,
  SimpleTable,
  StageTag,
  WorkflowTable,
} from "@/features/employer/separation/separation-detail-tables";
import {
  getCaseBlacklist,
  getCaseExitInterview,
  getCaseFnf,
  getEmployeeDeactivation,
  getResignationCase,
  getTerminationCase,
  listClearanceWorkflows,
  listDeactivationBlockers,
  listFnfWorkflows,
  listResignationApprovers,
  listResignationClearance,
  listResignationHistory,
  listResignationWorkflows,
  listTerminationClearance,
  listTerminationHistory,
  type SeparationCaseHeader,
} from "@/features/employer/separation/queries";
import { EntityLink } from "@/shared/entity-link";
import { formatDate } from "@/shared/format-date";

async function loadCase(
  employerId: number,
  kind: "resignation" | "termination",
  caseId: number,
): Promise<SeparationCaseHeader | null> {
  return kind === "resignation"
    ? getResignationCase(employerId, caseId)
    : getTerminationCase(employerId, caseId);
}

function missing(): React.JSX.Element {
  return <Alert showIcon type="error" title="Separation case was not found for this employer." />;
}

export async function SeparationHeaderSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const loaded = await captureQueryScript(() => loadCase(employerId, kind, caseId));
  const row = loaded.result;
  if (!row) return missing();
  return (
    <Card title={kind === "resignation" ? `Resignation ${row.caseId}` : `Termination ${row.caseId}`}>
      <Descriptions
        size="small"
        column={2}
        items={[
          {
            key: "employee",
            label: "Employee",
            children: (
              <EntityLink
                employerId={employerId}
                entity={{ kind: "employee", employmentNumber: row.employmentNumber }}
              >
                {row.employmentNumber} {row.fullName}
              </EntityLink>
            ),
          },
          { key: "type", label: "Type", children: row.separationType ?? "—" },
          { key: "reason", label: "Reason", children: row.reason ?? "—" },
          { key: "status", label: "Status", children: row.approveStatus?.trim() || "—" },
          { key: "stage", label: "Stage", children: <StageTag stage={row.stage} /> },
          { key: "closed", label: "Closed", children: row.isClosed ? "Yes" : "No" },
          { key: "date", label: kind === "resignation" ? "Resignation date" : "Created", children: formatDate(row.resignationDate) },
          { key: "requested", label: "Requested date", children: formatDate(row.requestedDate) },
          { key: "actual", label: "Actual relieving", children: formatDate(row.actualDate) },
          { key: "lwd", label: "Last working date", children: formatDate(row.lastWorkingDate) },
          { key: "notice", label: "Notice days", children: row.noticePeriodDays ?? "—" },
          { key: "shortfall", label: "Notice shortfall", children: row.noticePeriodShortfall ?? "—" },
          { key: "raised", label: "Raised by", children: row.raisedByName ?? "—" },
          { key: "evidence", label: "Evidence file", children: row.evidenceFileName ?? "—" },
          { key: "comments", label: "Comments", children: row.comments ?? "—" },
          { key: "manager", label: "Manager comments", children: row.managerComments ?? "—" },
          { key: "hr", label: "HR comments", children: row.hrComments ?? "—" },
          { key: "pullback", label: "Pullback comments", children: row.pullbackComments ?? "—" },
          { key: "pullbackDate", label: "Pullback date", children: formatDate(row.pullbackDate) },
          { key: "active", label: "Employee active", children: row.employeeActive ?? "—" },
        ]}
      />
    </Card>
  );
}

export async function SeparationApproversSlot({
  employerId,
  caseId,
}: {
  employerId: number;
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await getResignationCase(employerId, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() => listResignationApprovers(caseId));
  return (
    <Card title="Approver decisions">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="resignationApproverDetailId"
        rows={loaded.result.map((row) => ({
          resignationApproverDetailId: row.resignationApproverDetailId,
          approverLevel: row.approverLevel,
          approverName: row.approverName,
          recommendedReleavingDate: formatDate(row.recommendedReleavingDate),
          noticePeriodShortfall: row.noticePeriodShortfall,
          isReplacementRequired: row.isReplacementRequired ? "Yes" : "No",
          isRehireEligible: row.isRehireEligible ? "Yes" : "No",
          approverComments: row.approverComments,
          hrReason: row.hrReason,
          rehireRemarks: row.rehireRemarks,
          isHrApprovalLevel: row.isHrApprovalLevel ? "Yes" : "No",
        }))}
        columns={[
          { title: "Level", dataIndex: "approverLevel" },
          { title: "Approver", dataIndex: "approverName" },
          { title: "Recommended relieving", dataIndex: "recommendedReleavingDate" },
          { title: "Shortfall", dataIndex: "noticePeriodShortfall" },
          { title: "Replacement", dataIndex: "isReplacementRequired" },
          { title: "Rehire", dataIndex: "isRehireEligible" },
          { title: "Comments", dataIndex: "approverComments" },
          { title: "HR reason", dataIndex: "hrReason" },
          { title: "Rehire remarks", dataIndex: "rehireRemarks" },
          { title: "HR level", dataIndex: "isHrApprovalLevel" },
        ]}
      />
    </Card>
  );
}

export async function SeparationWorkflowSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(async () => {
    const approval = kind === "resignation" ? await listResignationWorkflows(caseId) : [];
    const clearance =
      kind === "resignation"
        ? await listResignationClearance(caseId)
        : await listTerminationClearance(caseId);
    const clearanceFlow = await listClearanceWorkflows(
      clearance.map((row) => row.activityDetailId),
      kind === "resignation" ? "ResignationActivity" : "TerminationActivity",
    );
    const fnf = await getCaseFnf(
      header.employeeId,
      kind === "resignation" ? caseId : null,
      kind === "termination" ? caseId : null,
    );
    const fnfFlow = await listFnfWorkflows(fnf.masters.map((row) => row.fnfId));
    return [...approval, ...clearanceFlow, ...fnfFlow];
  });
  return (
    <Card title="Workflow">
      <WorkflowTable
        queryScript={loaded.script}
        rows={loaded.result.map((row) => ({
          transId: row.transId,
          requestType: row.requestType,
          approvalLevel: row.approvalLevel,
          managerName: row.managerName,
          approveStatus: row.approveStatus,
          isDeleted: row.isDeleted,
          comments: row.comments,
          createdDate: formatDate(row.createdDate),
        }))}
      />
    </Card>
  );
}

export async function SeparationClearanceSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() =>
    kind === "resignation" ? listResignationClearance(caseId) : listTerminationClearance(caseId),
  );
  return (
    <Card title="Clearance activities">
      <ClearanceDetailTable
        queryScript={loaded.script}
        rows={loaded.result.map((row) => ({
          activityDetailId: row.activityDetailId,
          activityName: row.activityName,
          ownerName: row.ownerName,
          dueDate: formatDate(row.dueDate),
          approveStatus: row.approveStatus,
          comments: row.comments,
          recoveryAmount: row.recoveryAmount,
          onHold: row.onHold,
          reInitiateReason: row.reInitiateReason,
        }))}
      />
    </Card>
  );
}

export async function SeparationInterviewSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() =>
    getCaseExitInterview(
      header.employeeId,
      caseId,
      kind === "termination" ? "Termination" : "Resignation",
    ),
  );
  const interview = loaded.result;
  return (
    <Card title="Exit interview">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="scheduledId"
        rows={interview.schedules.map((row) => ({
          scheduledId: row.scheduledId,
          separationType: row.separationType,
          submittedDate: formatDate(row.submittedDate),
          submittedDate2: formatDate(row.submittedDate2),
          lastModifyDate: formatDate(row.lastModifyDate),
        }))}
        columns={[
          { title: "Schedule", dataIndex: "scheduledId" },
          { title: "Type", dataIndex: "separationType" },
          { title: "Submitted", dataIndex: "submittedDate" },
          { title: "Submitted 2", dataIndex: "submittedDate2" },
          { title: "Modified", dataIndex: "lastModifyDate" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="exitInterviewDetailId"
        rows={interview.answers.map((row) => ({
          exitInterviewDetailId: row.exitInterviewDetailId,
          questionnaireId: row.questionnaireId,
          enteredText: row.enteredText,
          additionalComments: row.additionalComments,
          questionnaireComments: row.questionnaireComments,
        }))}
        columns={[
          { title: "Answer", dataIndex: "exitInterviewDetailId" },
          { title: "Question", dataIndex: "questionnaireId" },
          { title: "Text", dataIndex: "enteredText" },
          { title: "Additional", dataIndex: "additionalComments" },
          { title: "Comments", dataIndex: "questionnaireComments" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="exitInterviewCommentId"
        rows={interview.hrComments.map((row) => ({
          exitInterviewCommentId: row.exitInterviewCommentId,
          comments: row.comments,
          isReset: row.isReset ? "Yes" : "No",
          lastModifyDate: formatDate(row.lastModifyDate),
        }))}
        columns={[
          { title: "HR comment", dataIndex: "exitInterviewCommentId" },
          { title: "Comments", dataIndex: "comments" },
          { title: "Reset", dataIndex: "isReset" },
          { title: "Modified", dataIndex: "lastModifyDate" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="exitInterviewOutcomeId"
        rows={interview.outcomes.map((row) => ({
          exitInterviewOutcomeId: row.exitInterviewOutcomeId,
          outcomeType: row.outcomeType,
          separationReasonName: row.separationReasonName,
          remark: row.remark,
          isSystemAction: row.isSystemAction ? "Yes" : "No",
          actionDate: formatDate(row.actionDate),
        }))}
        columns={[
          { title: "Outcome", dataIndex: "exitInterviewOutcomeId" },
          { title: "Type", dataIndex: "outcomeType" },
          { title: "Reason", dataIndex: "separationReasonName" },
          { title: "Remark", dataIndex: "remark" },
          { title: "System", dataIndex: "isSystemAction" },
          { title: "Date", dataIndex: "actionDate" },
        ]}
      />
    </Card>
  );
}

export async function SeparationDeactivationSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() =>
    getEmployeeDeactivation(
      employerId,
      header.employeeId,
      header.deactivationComments,
      kind === "resignation" ? caseId : null,
    ),
  );
  const view = loaded.result;
  return (
    <Card title="Deactivation">
      <Descriptions
        size="small"
        column={2}
        items={[
          { key: "active", label: "Active", children: view.employeeActive ?? "—" },
          { key: "date", label: "Deactivation date", children: formatDate(view.deactivationDate) },
          { key: "lwd", label: "Info LWD", children: formatDate(view.infoLastWorkingDate) },
          { key: "dot", label: "Date of termination", children: formatDate(view.dateOfTermination) },
          { key: "comments", label: "Case comments", children: view.caseComments ?? "—" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="deactivationDetailId"
        rows={view.details.map((row) => ({
          deactivationDetailId: row.deactivationDetailId,
          separationTypeId: row.separationTypeId,
          comments: row.comments,
          createdDate: formatDate(row.createdDate),
        }))}
        columns={[
          { title: "Detail", dataIndex: "deactivationDetailId" },
          { title: "Type", dataIndex: "separationTypeId" },
          { title: "Comments", dataIndex: "comments" },
          { title: "Created", dataIndex: "createdDate" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="employeeAutoDeactivationId"
        rows={view.autoAttempts.map((row) => ({
          employeeAutoDeactivationId: row.employeeAutoDeactivationId,
          lastWorkingDate: formatDate(row.lastWorkingDate),
          status: row.status,
          failedReason: row.failedReason,
          createdDate: formatDate(row.createdDate),
        }))}
        columns={[
          { title: "Auto id", dataIndex: "employeeAutoDeactivationId" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          { title: "Status", dataIndex: "status" },
          { title: "Failure", dataIndex: "failedReason" },
          { title: "Created", dataIndex: "createdDate" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="requestType"
        rows={view.gateLeftovers.map((row, index) => ({
          key: index,
          requestType: row.requestType,
          employeeName: row.employeeName,
          createdDate: formatDate(row.createdDate),
          isDeleted: row.isDeleted ? "Yes" : "No",
        }))}
        columns={[
          { title: "Gate type", dataIndex: "requestType" },
          { title: "Name", dataIndex: "employeeName" },
          { title: "Created", dataIndex: "createdDate" },
          { title: "Deleted", dataIndex: "isDeleted" },
        ]}
      />
    </Card>
  );
}

export async function SeparationFnfSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() =>
    getCaseFnf(
      header.employeeId,
      kind === "resignation" ? caseId : null,
      kind === "termination" ? caseId : null,
    ),
  );
  const view = loaded.result;
  return (
    <Card title="Full and final">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="fnfId"
        rows={view.masters.map((row) => ({
          fnfId: row.fnfId,
          separationType: row.separationType,
          fnfStatus: row.fnfStatus,
          customFnfStatus: row.customFnfStatus,
          lastWorkingDate: formatDate(row.lastWorkingDate),
          payableDays: row.payableDays,
          leaveBalanceAdjustment: row.leaveBalanceAdjustment,
          daysAdjustment: row.daysAdjustment,
          amountAdjustment: row.amountAdjustment,
          comments: row.comments,
          isPullback: row.isPullback ? "Yes" : "No",
        }))}
        columns={[
          { title: "F&F id", dataIndex: "fnfId" },
          { title: "Type", dataIndex: "separationType" },
          { title: "Status", dataIndex: "fnfStatus" },
          { title: "Custom", dataIndex: "customFnfStatus" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          { title: "Payable days", dataIndex: "payableDays" },
          { title: "Leave adj.", dataIndex: "leaveBalanceAdjustment" },
          { title: "Days adj.", dataIndex: "daysAdjustment" },
          { title: "Amount adj.", dataIndex: "amountAdjustment" },
          { title: "Comments", dataIndex: "comments" },
          { title: "Pullback", dataIndex: "isPullback" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="id"
        rows={view.snapshots.map((row) => ({
          id: row.id,
          fnfId: row.fnfId,
          employmentNumber: row.employmentNumber,
          unitName: row.unitName,
          noticePeriodShortfall: row.noticePeriodShortfall,
          finalPayableDays: row.finalPayableDays,
          recoveryFromClearance: row.recoveryFromClearance,
        }))}
        columns={[
          { title: "Snapshot", dataIndex: "id" },
          { title: "F&F", dataIndex: "fnfId" },
          { title: "Employment no.", dataIndex: "employmentNumber" },
          { title: "Unit", dataIndex: "unitName" },
          { title: "Shortfall", dataIndex: "noticePeriodShortfall" },
          { title: "Payable days", dataIndex: "finalPayableDays" },
          { title: "Clearance recovery", dataIndex: "recoveryFromClearance" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="fnfRecoveryId"
        rows={view.recoveries.map((row) => ({
          fnfRecoveryId: row.fnfRecoveryId,
          fnfId: row.fnfId,
          recoveryType: row.recoveryType,
          eligibilityAmount: row.eligibilityAmount,
          recoveryAmount: row.recoveryAmount,
          isWaiveOff: row.isWaiveOff ? "Yes" : "No",
          comments: row.comments,
        }))}
        columns={[
          { title: "Recovery", dataIndex: "fnfRecoveryId" },
          { title: "Type", dataIndex: "recoveryType" },
          { title: "Eligible", dataIndex: "eligibilityAmount" },
          { title: "Amount", dataIndex: "recoveryAmount" },
          { title: "Waived", dataIndex: "isWaiveOff" },
          { title: "Comments", dataIndex: "comments" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="fnfLeaveId"
        rows={view.leaves.map((row) => ({
          fnfLeaveId: row.fnfLeaveId,
          leaveCode: row.leaveCode,
          leaveName: row.leaveName,
          balance: row.balance,
          adjustment: row.adjustment,
          encashment: row.encashment,
          recovery: row.recovery,
        }))}
        columns={[
          { title: "Leave", dataIndex: "leaveCode" },
          { title: "Name", dataIndex: "leaveName" },
          { title: "Balance", dataIndex: "balance" },
          { title: "Adjustment", dataIndex: "adjustment" },
          { title: "Encashment", dataIndex: "encashment" },
          { title: "Recovery", dataIndex: "recovery" },
        ]}
      />
      <SimpleTable
        queryScript={loaded.script}
        rowKey="fnfPayableDaysId"
        rows={view.payableDays.map((row) => ({
          fnfPayableDaysId: row.fnfPayableDaysId,
          lastWorkingMonthDays: row.lastWorkingMonthDays,
          lopDays: row.lopDays,
          payableDays: row.payableDays,
          overtimeDays: row.overtimeDays,
        }))}
        columns={[
          { title: "Month days", dataIndex: "lastWorkingMonthDays" },
          { title: "LOP", dataIndex: "lopDays" },
          { title: "Payable", dataIndex: "payableDays" },
          { title: "Overtime", dataIndex: "overtimeDays" },
        ]}
      />
    </Card>
  );
}

export async function SeparationBlacklistSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() =>
    getCaseBlacklist(employerId, caseId, kind === "termination" ? "Termination" : "Resignation"),
  );
  return (
    <Card title="Blacklist">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="blacklistId"
        rows={loaded.result.map((row) => ({
          blacklistId: row.blacklistId,
          reasonText: row.reasonText,
          additionalDetails: row.additionalDetails,
          originatedFrom: row.originatedFrom,
          status: row.status,
          blacklistedOn: formatDate(row.blacklistedOn),
          removedComments: row.removedComments,
          removedOn: formatDate(row.removedOn),
          isActive: row.isActive ? "Yes" : "No",
        }))}
        columns={[
          { title: "Id", dataIndex: "blacklistId" },
          { title: "Reason", dataIndex: "reasonText" },
          { title: "Details", dataIndex: "additionalDetails" },
          { title: "Origin", dataIndex: "originatedFrom" },
          { title: "Status", dataIndex: "status" },
          { title: "On", dataIndex: "blacklistedOn" },
          { title: "Removed comments", dataIndex: "removedComments" },
          { title: "Removed", dataIndex: "removedOn" },
          { title: "Active", dataIndex: "isActive" },
        ]}
      />
    </Card>
  );
}

export async function SeparationBlockersSlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  const loaded = await captureQueryScript(() => listDeactivationBlockers(header.employeeId));
  return (
    <Card title="Deactivation blockers">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="requestType"
        rows={loaded.result.map((row, index) => ({
          key: `${row.requestType}-${index}`,
          requestType: row.requestType,
          employeeName: row.employeeName,
        }))}
        columns={[
          { title: "Request type", dataIndex: "requestType" },
          { title: "Person", dataIndex: "employeeName" },
        ]}
      />
    </Card>
  );
}

export async function SeparationHistorySlot({
  employerId,
  kind,
  caseId,
}: {
  employerId: number;
  kind: "resignation" | "termination";
  caseId: number;
}): Promise<React.JSX.Element> {
  const header = await loadCase(employerId, kind, caseId);
  if (!header) return missing();
  if (kind === "resignation") {
    const loaded = await captureQueryScript(() => listResignationHistory(caseId));
    return (
      <Card title="Case history">
        <SimpleTable
          queryScript={loaded.script}
          rowKey="resignationDetailHistoryId"
          rows={loaded.result.map((row) => ({
            resignationDetailHistoryId: row.resignationDetailHistoryId,
            action: row.action,
            terminationDate: formatDate(row.terminationDate),
            retirementDate: formatDate(row.retirementDate),
            actualReleavingDate: formatDate(row.actualReleavingDate),
            contractEndDate: formatDate(row.contractEndDate),
            hrComments: row.hrComments,
            historyCreatedOn: formatDate(row.historyCreatedOn),
          }))}
          columns={[
            { title: "Id", dataIndex: "resignationDetailHistoryId" },
            { title: "Action", dataIndex: "action" },
            { title: "Termination", dataIndex: "terminationDate" },
            { title: "Retirement", dataIndex: "retirementDate" },
            { title: "Actual relieving", dataIndex: "actualReleavingDate" },
            { title: "Contract end", dataIndex: "contractEndDate" },
            { title: "HR comments", dataIndex: "hrComments" },
            { title: "Created", dataIndex: "historyCreatedOn" },
          ]}
        />
      </Card>
    );
  }
  const loaded = await captureQueryScript(() => listTerminationHistory(caseId));
  return (
    <Card title="Case history">
      <SimpleTable
        queryScript={loaded.script}
        rowKey="terminationDetailHistoryId"
        rows={loaded.result.map((row) => ({
          terminationDetailHistoryId: row.terminationDetailHistoryId,
          approveStatus: row.approveStatus,
          lastWorkingDate: formatDate(row.lastWorkingDate),
          hrComments: row.hrComments,
          pullbackComments: row.pullbackComments,
          isClosed: row.isClosed ? "Yes" : "No",
          lastModifyDate: formatDate(row.lastModifyDate),
          createdDate: formatDate(row.createdDate),
        }))}
        columns={[
          { title: "Id", dataIndex: "terminationDetailHistoryId" },
          { title: "Status", dataIndex: "approveStatus" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          { title: "HR comments", dataIndex: "hrComments" },
          { title: "Pullback", dataIndex: "pullbackComments" },
          { title: "Closed", dataIndex: "isClosed" },
          { title: "Modified", dataIndex: "lastModifyDate" },
          { title: "Created", dataIndex: "createdDate" },
        ]}
      />
    </Card>
  );
}
