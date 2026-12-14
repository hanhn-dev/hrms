import { captureQueryScript } from "@hrms/db";
import { Card } from "antd";
import {
  ClearanceTable,
  DeactivationTable,
  FnfTable,
  ResignationTable,
  TerminationTable,
} from "@/features/employer/separation/separation-tables";
import { SimpleTable } from "@/features/employer/separation/separation-detail-tables";
import {
  getSeparationConfiguration,
  listClearanceActivities,
  listDueDeactivations,
  listFnfCases,
  listResignations,
  listTerminations,
} from "@/features/employer/separation/queries";
import type {
  SeparationStatusFilter,
  SeparationTab,
} from "@/features/employer/separation/separation-source";
import { formatDate } from "@/shared/format-date";

export async function SeparationTabSlot({
  employerId,
  tab,
  page,
  pageSize,
  search,
  status,
}: {
  employerId: number;
  tab: SeparationTab;
  page: number;
  pageSize: number;
  search: string | null;
  status: SeparationStatusFilter;
}): Promise<React.JSX.Element> {
  const filters = { page, pageSize, q: search, status };
  const state = {
    employerId,
    tab,
    page,
    pageSize,
    search: search ?? "",
    status,
  };

  if (tab === "terminations") {
    const loaded = await captureQueryScript(() => listTerminations(employerId, filters));
    return (
      <TerminationTable
        {...state}
        page={loaded.result.page}
        pageSize={loaded.result.pageSize}
        total={loaded.result.totalCount}
        queryScript={loaded.script}
        rows={loaded.result.rows.map((row) => ({
          ...row,
          createdDate: formatDate(row.createdDate),
          lastWorkingDate: formatDate(row.lastWorkingDate),
          requestedLastWorkingDate: formatDate(row.requestedLastWorkingDate),
        }))}
      />
    );
  }

  if (tab === "clearance") {
    const loaded = await captureQueryScript(() => listClearanceActivities(employerId, filters));
    return (
      <ClearanceTable
        {...state}
        page={loaded.result.page}
        pageSize={loaded.result.pageSize}
        total={loaded.result.totalCount}
        queryScript={loaded.script}
        rows={loaded.result.rows.map((row) => ({
          ...row,
          dueDate: formatDate(row.dueDate),
        }))}
      />
    );
  }

  if (tab === "fnf") {
    const loaded = await captureQueryScript(() => listFnfCases(employerId, filters));
    return (
      <FnfTable
        {...state}
        page={loaded.result.page}
        pageSize={loaded.result.pageSize}
        total={loaded.result.totalCount}
        queryScript={loaded.script}
        rows={loaded.result.rows.map((row) => ({
          ...row,
          lastWorkingDate: formatDate(row.lastWorkingDate),
        }))}
      />
    );
  }

  if (tab === "deactivations") {
    const loaded = await captureQueryScript(() => listDueDeactivations(employerId, filters));
    return (
      <DeactivationTable
        {...state}
        page={loaded.result.page}
        pageSize={loaded.result.pageSize}
        total={loaded.result.totalCount}
        queryScript={loaded.script}
        rows={loaded.result.rows.map((row) => ({
          ...row,
          lastWorkingDate: formatDate(row.lastWorkingDate),
        }))}
      />
    );
  }

  if (tab === "config") {
    const loaded = await captureQueryScript(() => getSeparationConfiguration(employerId));
    return (
      <div className="flex flex-col gap-4">
        <Card title="Resignation configuration">
          <SimpleTable
            queryScript={loaded.script}
            rowKey="configurationId"
            rows={loaded.result.rows.map((row) => ({
              configurationId: row.configurationId,
              configurationType: row.configurationType,
              isActive: row.isActive ? "Yes" : "No",
              isDeleted: row.isDeleted ? "Yes" : "No",
              enableBackdatedResignation: row.enableBackdatedResignation ? "Yes" : "No",
              enableCurrentDate: row.enableCurrentDate ? "Yes" : "No",
              enableAutoApproval: row.enableAutoApproval ? "Yes" : "No",
              autoApproveReject: row.autoApproveReject,
              autoApprovalRejectionInDays: row.autoApprovalRejectionInDays,
              enableLastWorkingDate: row.enableLastWorkingDate ? "Yes" : "No",
              clearanceApproverMapping: row.clearanceApproverMapping,
              enableAutoDeactivationOnResignation: row.enableAutoDeactivationOnResignation
                ? "Yes"
                : "No",
              enableAutoDeactivationOnTermination: row.enableAutoDeactivationOnTermination
                ? "Yes"
                : "No",
              exitInterviewInititationType: row.exitInterviewInititationType,
              leavesAllowedDuringNotice: row.leavesAllowedDuringNotice,
            }))}
            columns={[
              { title: "Id", dataIndex: "configurationId" },
              { title: "Type", dataIndex: "configurationType" },
              { title: "Active", dataIndex: "isActive" },
              { title: "Deleted", dataIndex: "isDeleted" },
              { title: "Backdated", dataIndex: "enableBackdatedResignation" },
              { title: "Current date", dataIndex: "enableCurrentDate" },
              { title: "Auto approval", dataIndex: "enableAutoApproval" },
              { title: "Auto action", dataIndex: "autoApproveReject" },
              { title: "Auto days", dataIndex: "autoApprovalRejectionInDays" },
              { title: "LWD", dataIndex: "enableLastWorkingDate" },
              { title: "Clearance mapping", dataIndex: "clearanceApproverMapping" },
              { title: "Auto deactivate resignation", dataIndex: "enableAutoDeactivationOnResignation" },
              { title: "Auto deactivate termination", dataIndex: "enableAutoDeactivationOnTermination" },
              { title: "Exit interview", dataIndex: "exitInterviewInititationType" },
              { title: "Notice leaves", dataIndex: "leavesAllowedDuringNotice" },
            ]}
          />
        </Card>
        <Card title="Auto exit interview setup">
          <SimpleTable
            queryScript={loaded.script}
            rowKey="setupAutoExitInterviewId"
            rows={loaded.result.autoInterview.map((row) => ({
              setupAutoExitInterviewId: row.setupAutoExitInterviewId,
              noOfDays: row.noOfDays,
              isActive: row.isActive ? "Yes" : "No",
              effectiveFrom: formatDate(row.effectiveFrom),
              exitInterviewConductOn: row.exitInterviewConductOn,
              sendEmailForExitInterviewForm: row.sendEmailForExitInterviewForm ? "Yes" : "No",
            }))}
            columns={[
              { title: "Id", dataIndex: "setupAutoExitInterviewId" },
              { title: "Days", dataIndex: "noOfDays" },
              { title: "Active", dataIndex: "isActive" },
              { title: "Effective from", dataIndex: "effectiveFrom" },
              { title: "Conduct on", dataIndex: "exitInterviewConductOn" },
              { title: "Email form", dataIndex: "sendEmailForExitInterviewForm" },
            ]}
          />
        </Card>
      </div>
    );
  }

  const loaded = await captureQueryScript(() => listResignations(employerId, filters));
  return (
    <ResignationTable
      {...state}
      page={loaded.result.page}
      pageSize={loaded.result.pageSize}
      total={loaded.result.totalCount}
      queryScript={loaded.script}
      rows={loaded.result.rows.map((row) => ({
        ...row,
        resignationDate: formatDate(row.resignationDate),
        lastWorkingDate: formatDate(row.lastWorkingDate),
        requestedReleavingDate: formatDate(row.requestedReleavingDate),
        actualReleavingDate: formatDate(row.actualReleavingDate),
      }))}
    />
  );
}
