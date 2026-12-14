"use client";

import { Select, Tag } from "antd";
import { useRouter } from "next/navigation";
import { DataTable } from "@/shared/ui/data-table";
import { EntityLink } from "@/shared/entity-link";
import {
  clearanceStatusLabel,
  resignationStageColor,
  resignationStageLabel,
  separationHref,
  type SeparationStatusFilter,
  type SeparationTab,
} from "@/features/employer/separation/separation-source";

type ListState = {
  employerId: number;
  tab: SeparationTab;
  page: number;
  pageSize: number;
  search: string;
  status: SeparationStatusFilter;
  total: number;
  queryScript: string;
};

function StatusFilter({
  employerId,
  tab,
  pageSize,
  search,
  status,
}: {
  employerId: number;
  tab: SeparationTab;
  pageSize: number;
  search: string;
  status: SeparationStatusFilter;
}): React.JSX.Element {
  const router = useRouter();
  return (
    <Select
      className="mb-3 min-w-44"
      value={status}
      options={[
        { value: "all", label: "All statuses" },
        { value: "pending", label: "Pending" },
        { value: "approved", label: "Approved" },
        { value: "rejected", label: "Rejected" },
        { value: "pullback", label: "Pullback" },
        { value: "closed", label: "Closed" },
        { value: "none", label: "No status" },
      ]}
      onChange={(next: SeparationStatusFilter) => {
        router.push(
          separationHref(employerId, {
            tab,
            page: 1,
            pageSize,
            q: search || null,
            status: next,
          }),
        );
      }}
    />
  );
}

function paging(state: ListState, label: string) {
  return {
    current: state.page,
    pageSize: state.pageSize,
    total: state.total,
    showSizeChanger: true,
    showTotal: (count: number) => `${count} ${label}`,
  };
}

export type ResignationTableRow = {
  resignationDetailId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  reason: string | null;
  approveStatus: string | null;
  stage: string;
  isClosed: boolean;
  resignationDate: string;
  lastWorkingDate: string;
  requestedReleavingDate: string;
  actualReleavingDate: string;
};

export function ResignationTable({
  rows,
  ...state
}: ListState & { rows: ResignationTableRow[] }): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    separationHref(state.employerId, {
      tab: state.tab,
      page: next.page,
      pageSize: next.pageSize ?? state.pageSize,
      q: next.q === undefined ? state.search || null : next.q,
      status: state.status,
    });
  return (
    <>
      <StatusFilter {...state} />
      <DataTable
        queryScript={state.queryScript}
        rowKey="resignationDetailId"
        dataSource={rows}
        size="small"
        scroll={{ x: "max-content" }}
        searchQuery={state.search}
        onSearch={(next) => {
          router.push(href({ page: 1, q: next || null }));
        }}
        pagination={{
          ...paging(state, "resignations"),
          onChange: (next, nextSize) => {
            router.push(href({ page: next, pageSize: nextSize, q: state.search || null }));
          },
        }}
        columns={[
          {
            title: "Id",
            dataIndex: "resignationDetailId",
            render: (value: number) => (
              <EntityLink
                employerId={state.employerId}
                entity={{ kind: "separationResignation", resignationDetailId: value }}
              >
                {value}
              </EntityLink>
            ),
          },
          {
            title: "Employment no.",
            dataIndex: "employmentNumber",
            render: (value: string) => (
              <EntityLink employerId={state.employerId} entity={{ kind: "employee", employmentNumber: value }}>
                {value}
              </EntityLink>
            ),
          },
          {
            title: "Name",
            dataIndex: "fullName",
            render: (value: string, row: ResignationTableRow) => (
              <EntityLink
                employerId={state.employerId}
                entity={{ kind: "employee", employmentNumber: row.employmentNumber }}
              >
                {value}
              </EntityLink>
            ),
          },
          { title: "Type", dataIndex: "separationType" },
          { title: "Reason", dataIndex: "reason" },
          { title: "Resignation date", dataIndex: "resignationDate" },
          { title: "Requested relieving", dataIndex: "requestedReleavingDate" },
          { title: "Actual relieving", dataIndex: "actualReleavingDate" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          {
            title: "Status",
            dataIndex: "approveStatus",
            render: (value: string | null) => value?.trim() || "—",
          },
          {
            title: "Stage",
            dataIndex: "stage",
            render: (value: string) => (
              <Tag color={resignationStageColor(value)}>{resignationStageLabel(value)}</Tag>
            ),
          },
          {
            title: "Closed",
            dataIndex: "isClosed",
            render: (value: boolean) => (value ? "Yes" : "No"),
          },
        ]}
      />
    </>
  );
}

export type TerminationTableRow = {
  terminationDetailId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  reason: string | null;
  approveStatus: string | null;
  stage: string;
  isClosed: boolean;
  createdDate: string;
  lastWorkingDate: string;
  requestedLastWorkingDate: string;
};

export function TerminationTable({
  rows,
  ...state
}: ListState & { rows: TerminationTableRow[] }): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    separationHref(state.employerId, {
      tab: state.tab,
      page: next.page,
      pageSize: next.pageSize ?? state.pageSize,
      q: next.q === undefined ? state.search || null : next.q,
      status: state.status,
    });
  return (
    <>
      <StatusFilter {...state} />
      <DataTable
        queryScript={state.queryScript}
        rowKey="terminationDetailId"
        dataSource={rows}
        size="small"
        scroll={{ x: "max-content" }}
        searchQuery={state.search}
        onSearch={(next) => {
          router.push(href({ page: 1, q: next || null }));
        }}
        pagination={{
          ...paging(state, "terminations"),
          onChange: (next, nextSize) => {
            router.push(href({ page: next, pageSize: nextSize, q: state.search || null }));
          },
        }}
        columns={[
          {
            title: "Id",
            dataIndex: "terminationDetailId",
            render: (value: number) => (
              <EntityLink
                employerId={state.employerId}
                entity={{ kind: "separationTermination", terminationDetailId: value }}
              >
                {value}
              </EntityLink>
            ),
          },
          {
            title: "Employment no.",
            dataIndex: "employmentNumber",
            render: (value: string) => (
              <EntityLink employerId={state.employerId} entity={{ kind: "employee", employmentNumber: value }}>
                {value}
              </EntityLink>
            ),
          },
          { title: "Name", dataIndex: "fullName" },
          { title: "Type", dataIndex: "separationType" },
          { title: "Reason", dataIndex: "reason" },
          { title: "Created", dataIndex: "createdDate" },
          { title: "Requested LWD", dataIndex: "requestedLastWorkingDate" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          {
            title: "Status",
            dataIndex: "approveStatus",
            render: (value: string | null) => value?.trim() || "—",
          },
          {
            title: "Stage",
            dataIndex: "stage",
            render: (value: string) => (
              <Tag color={resignationStageColor(value)}>{resignationStageLabel(value)}</Tag>
            ),
          },
          {
            title: "Closed",
            dataIndex: "isClosed",
            render: (value: boolean) => (value ? "Yes" : "No"),
          },
        ]}
      />
    </>
  );
}

export type ClearanceTableRow = {
  kind: "resignation" | "termination";
  activityDetailId: number;
  caseId: number | null;
  employmentNumber: string;
  fullName: string;
  activityName: string | null;
  approveStatus: string | null;
  dueDate: string;
  onHold: string | null;
};

export function ClearanceTable({
  rows,
  ...state
}: ListState & { rows: ClearanceTableRow[] }): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    separationHref(state.employerId, {
      tab: state.tab,
      page: next.page,
      pageSize: next.pageSize ?? state.pageSize,
      q: next.q === undefined ? state.search || null : next.q,
      status: state.status,
    });
  return (
    <>
      <StatusFilter {...state} />
      <DataTable
        queryScript={state.queryScript}
        rowKey={(row) => `${row.kind}-${row.activityDetailId}`}
        dataSource={rows}
        size="small"
        scroll={{ x: "max-content" }}
        searchQuery={state.search}
        onSearch={(next) => {
          router.push(href({ page: 1, q: next || null }));
        }}
        pagination={{
          ...paging(state, "clearance rows"),
          onChange: (next, nextSize) => {
            router.push(href({ page: next, pageSize: nextSize, q: state.search || null }));
          },
        }}
        columns={[
          { title: "Activity id", dataIndex: "activityDetailId" },
          { title: "Kind", dataIndex: "kind" },
          {
            title: "Case",
            dataIndex: "caseId",
            render: (value: number | null, row: ClearanceTableRow) =>
              value == null ? (
                "—"
              ) : row.kind === "termination" ? (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationTermination", terminationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ) : (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationResignation", resignationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ),
          },
          {
            title: "Employment no.",
            dataIndex: "employmentNumber",
            render: (value: string) => (
              <EntityLink employerId={state.employerId} entity={{ kind: "employee", employmentNumber: value }}>
                {value}
              </EntityLink>
            ),
          },
          { title: "Name", dataIndex: "fullName" },
          { title: "Activity", dataIndex: "activityName" },
          {
            title: "Status",
            dataIndex: "approveStatus",
            render: (value: string | null) => clearanceStatusLabel(value),
          },
          { title: "Due", dataIndex: "dueDate" },
          {
            title: "Hold",
            dataIndex: "onHold",
            render: (value: string | null) => (value === "H" ? "On hold" : value || "—"),
          },
        ]}
      />
    </>
  );
}

export type FnfTableRow = {
  fnfId: number;
  employmentNumber: string;
  fullName: string;
  separationType: string | null;
  fnfStatus: string | null;
  customFnfStatus: string | null;
  lastWorkingDate: string;
  resignationDetailId: number | null;
  terminationDetailId: number | null;
  isPullback: boolean;
};

export function FnfTable({
  rows,
  ...state
}: ListState & { rows: FnfTableRow[] }): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    separationHref(state.employerId, {
      tab: state.tab,
      page: next.page,
      pageSize: next.pageSize ?? state.pageSize,
      q: next.q === undefined ? state.search || null : next.q,
      status: state.status,
    });
  return (
    <>
      <StatusFilter {...state} />
      <DataTable
        queryScript={state.queryScript}
        rowKey="fnfId"
        dataSource={rows}
        size="small"
        scroll={{ x: "max-content" }}
        searchQuery={state.search}
        onSearch={(next) => {
          router.push(href({ page: 1, q: next || null }));
        }}
        pagination={{
          ...paging(state, "F&F rows"),
          onChange: (next, nextSize) => {
            router.push(href({ page: next, pageSize: nextSize, q: state.search || null }));
          },
        }}
        columns={[
          { title: "F&F id", dataIndex: "fnfId" },
          {
            title: "Employment no.",
            dataIndex: "employmentNumber",
            render: (value: string) => (
              <EntityLink employerId={state.employerId} entity={{ kind: "employee", employmentNumber: value }}>
                {value}
              </EntityLink>
            ),
          },
          { title: "Name", dataIndex: "fullName" },
          { title: "Type", dataIndex: "separationType" },
          { title: "Status", dataIndex: "fnfStatus" },
          { title: "Custom status", dataIndex: "customFnfStatus" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          {
            title: "Resignation",
            dataIndex: "resignationDetailId",
            render: (value: number | null) =>
              value == null ? (
                "—"
              ) : (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationResignation", resignationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ),
          },
          {
            title: "Termination",
            dataIndex: "terminationDetailId",
            render: (value: number | null) =>
              value == null ? (
                "—"
              ) : (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationTermination", terminationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ),
          },
          {
            title: "Pullback",
            dataIndex: "isPullback",
            render: (value: boolean) => (value ? "Yes" : "No"),
          },
        ]}
      />
    </>
  );
}

export type DeactivationTableRow = {
  kind: "resignation" | "termination";
  caseId: number;
  employmentNumber: string;
  fullName: string;
  approveStatus: string | null;
  lastWorkingDate: string;
  employeeActive: string | null;
  autoDeactivationStatus: string | null;
  autoDeactivationReason: string | null;
};

export function DeactivationTable({
  rows,
  ...state
}: ListState & { rows: DeactivationTableRow[] }): React.JSX.Element {
  const router = useRouter();
  const href = (next: { page?: number; pageSize?: number; q?: string | null }) =>
    separationHref(state.employerId, {
      tab: state.tab,
      page: next.page,
      pageSize: next.pageSize ?? state.pageSize,
      q: next.q === undefined ? state.search || null : next.q,
      status: state.status,
    });
  return (
    <>
      <StatusFilter {...state} />
      <DataTable
        queryScript={state.queryScript}
        rowKey={(row) => `${row.kind}-${row.caseId}`}
        dataSource={rows}
        size="small"
        scroll={{ x: "max-content" }}
        searchQuery={state.search}
        onSearch={(next) => {
          router.push(href({ page: 1, q: next || null }));
        }}
        pagination={{
          ...paging(state, "due deactivations"),
          onChange: (next, nextSize) => {
            router.push(href({ page: next, pageSize: nextSize, q: state.search || null }));
          },
        }}
        columns={[
          { title: "Kind", dataIndex: "kind" },
          {
            title: "Case",
            dataIndex: "caseId",
            render: (value: number, row: DeactivationTableRow) =>
              row.kind === "termination" ? (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationTermination", terminationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ) : (
                <EntityLink
                  employerId={state.employerId}
                  entity={{ kind: "separationResignation", resignationDetailId: value }}
                >
                  {value}
                </EntityLink>
              ),
          },
          {
            title: "Employment no.",
            dataIndex: "employmentNumber",
            render: (value: string) => (
              <EntityLink
                employerId={state.employerId}
                entity={{ kind: "employeeSeparation", employmentNumber: value }}
              >
                {value}
              </EntityLink>
            ),
          },
          { title: "Name", dataIndex: "fullName" },
          { title: "Status", dataIndex: "approveStatus" },
          { title: "LWD", dataIndex: "lastWorkingDate" },
          { title: "Active", dataIndex: "employeeActive" },
          { title: "Auto status", dataIndex: "autoDeactivationStatus" },
          { title: "Auto reason", dataIndex: "autoDeactivationReason" },
        ]}
      />
    </>
  );
}
