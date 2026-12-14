import { captureQueryScript } from "@hrms/db";
import { Alert, Card, Descriptions } from "antd";
import {
  CaseResignationTable,
  CaseTerminationTable,
  ClearanceDetailTable,
  SimpleTable,
} from "@/features/employer/separation/separation-detail-tables";
import { getEmployeeSeparation } from "@/features/employer/separation/queries";
import { EntityLink } from "@/shared/entity-link";
import { formatDate } from "@/shared/format-date";

export async function EmployeeSeparationProfileSlot({
  employerId,
  employmentNumber,
}: {
  employerId: number;
  employmentNumber: string;
}): Promise<React.JSX.Element> {
  try {
    const loaded = await captureQueryScript(() =>
      getEmployeeSeparation(employerId, employmentNumber),
    );
    const row = loaded.result;
    return (
      <Card title="Exit status">
        <Descriptions
          size="small"
          column={2}
          items={[
            { key: "active", label: "Active", children: row.isActive ?? "—" },
            { key: "lwd", label: "Last working date", children: formatDate(row.lastWorkingDate) },
            { key: "dot", label: "Date of termination", children: formatDate(row.dateOfTermination) },
            { key: "deact", label: "Deactivation date", children: formatDate(row.deactivationDate) },
            {
              key: "open",
              label: "Latest open case",
              children: row.latestOpen ? (
                <EntityLink
                  employerId={employerId}
                  entity={
                    row.latestOpen.kind === "termination"
                      ? {
                          kind: "separationTermination",
                          terminationDetailId: row.latestOpen.caseId,
                        }
                      : {
                          kind: "separationResignation",
                          resignationDetailId: row.latestOpen.caseId,
                        }
                  }
                >
                  {row.latestOpen.kind} {row.latestOpen.caseId}
                </EntityLink>
              ) : (
                "—"
              ),
            },
          ]}
        />
      </Card>
    );
  } catch {
    return <Alert showIcon type="error" title="Employee was not found." />;
  }
}

export async function EmployeeSeparationHistorySlot({
  employerId,
  employmentNumber,
}: {
  employerId: number;
  employmentNumber: string;
}): Promise<React.JSX.Element> {
  const loaded = await captureQueryScript(() =>
    getEmployeeSeparation(employerId, employmentNumber),
  );
  const row = loaded.result;
  return (
    <>
      <Card title="Resignations">
        <CaseResignationTable
          employerId={employerId}
          queryScript={loaded.script}
          rows={row.resignations.map((item) => ({
            resignationDetailId: item.resignationDetailId,
            employmentNumber: item.employmentNumber,
            approveStatus: item.approveStatus,
            stage: item.stage,
            lastWorkingDate: formatDate(item.lastWorkingDate),
            resignationDate: formatDate(item.resignationDate),
            isClosed: item.isClosed,
          }))}
        />
      </Card>
      <Card title="Terminations">
        <CaseTerminationTable
          employerId={employerId}
          queryScript={loaded.script}
          rows={row.terminations.map((item) => ({
            terminationDetailId: item.terminationDetailId,
            approveStatus: item.approveStatus,
            stage: item.stage,
            lastWorkingDate: formatDate(item.lastWorkingDate),
            createdDate: formatDate(item.createdDate),
            isClosed: item.isClosed,
          }))}
        />
      </Card>
    </>
  );
}

export async function EmployeeSeparationRelatedSlot({
  employerId,
  employmentNumber,
}: {
  employerId: number;
  employmentNumber: string;
}): Promise<React.JSX.Element> {
  const loaded = await captureQueryScript(() =>
    getEmployeeSeparation(employerId, employmentNumber),
  );
  const row = loaded.result;
  return (
    <>
      <Card title="Clearance">
        <ClearanceDetailTable
          queryScript={loaded.script}
          rows={row.clearance.map((item) => ({
            activityDetailId: item.activityDetailId,
            activityName: item.activityName,
            ownerName: item.ownerName,
            dueDate: formatDate(item.dueDate),
            approveStatus: item.approveStatus,
            comments: item.comments,
            recoveryAmount: item.recoveryAmount,
            onHold: item.onHold,
            reInitiateReason: item.reInitiateReason,
          }))}
        />
      </Card>
      <Card title="Exit interview">
        <SimpleTable
          queryScript={loaded.script}
          rowKey="scheduledId"
          rows={(row.interview?.schedules ?? []).map((item) => ({
            scheduledId: item.scheduledId,
            separationType: item.separationType,
            submittedDate: formatDate(item.submittedDate),
          }))}
          columns={[
            { title: "Schedule", dataIndex: "scheduledId" },
            { title: "Type", dataIndex: "separationType" },
            { title: "Submitted", dataIndex: "submittedDate" },
          ]}
        />
      </Card>
      <Card title="Full and final">
        <SimpleTable
          queryScript={loaded.script}
          rowKey="fnfId"
          rows={row.fnf.masters.map((item) => ({
            fnfId: item.fnfId,
            fnfStatus: item.fnfStatus,
            payableDays: item.payableDays,
            lastWorkingDate: formatDate(item.lastWorkingDate),
          }))}
          columns={[
            { title: "F&F id", dataIndex: "fnfId" },
            { title: "Status", dataIndex: "fnfStatus" },
            { title: "Payable days", dataIndex: "payableDays" },
            { title: "LWD", dataIndex: "lastWorkingDate" },
          ]}
        />
      </Card>
      <Card title="Deactivation blockers">
        <SimpleTable
          queryScript={loaded.script}
          rowKey="requestType"
          rows={row.blockers.map((item, index) => ({
            key: `${item.requestType}-${index}`,
            requestType: item.requestType,
            employeeName: item.employeeName,
          }))}
          columns={[
            { title: "Request type", dataIndex: "requestType" },
            { title: "Person", dataIndex: "employeeName" },
          ]}
        />
      </Card>
    </>
  );
}
