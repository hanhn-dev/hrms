"use client";

import { Tag } from "antd";
import { DataTable } from "@/shared/ui/data-table";
import { EntityLink } from "@/shared/entity-link";
import {
  clearanceStatusLabel,
  resignationStageColor,
  resignationStageLabel,
  workflowStatusLabel,
} from "@/features/employer/separation/separation-source";

export function SimpleTable({
  queryScript,
  rowKey,
  rows,
  columns,
}: {
  queryScript: string;
  rowKey: string;
  rows: Array<Record<string, string | number | boolean | null>>;
  columns: Array<{ title: string; dataIndex: string }>;
}): React.JSX.Element {
  return (
    <DataTable
      queryScript={queryScript}
      rowKey={rowKey}
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      pagination={false}
      columns={columns}
    />
  );
}

export function StageTag({ stage }: { stage: string }): React.JSX.Element {
  return <Tag color={resignationStageColor(stage)}>{resignationStageLabel(stage)}</Tag>;
}

export function CaseResignationTable({
  employerId,
  queryScript,
  rows,
}: {
  employerId: number;
  queryScript: string;
  rows: Array<{
    resignationDetailId: number;
    employmentNumber: string;
    approveStatus: string | null;
    stage: string;
    lastWorkingDate: string;
    resignationDate: string;
    isClosed: boolean;
  }>;
}): React.JSX.Element {
  return (
    <DataTable
      queryScript={queryScript}
      rowKey="resignationDetailId"
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      pagination={false}
      columns={[
        {
          title: "Id",
          dataIndex: "resignationDetailId",
          render: (value: number) => (
            <EntityLink
              employerId={employerId}
              entity={{ kind: "separationResignation", resignationDetailId: value }}
            >
              {value}
            </EntityLink>
          ),
        },
        { title: "Date", dataIndex: "resignationDate" },
        { title: "LWD", dataIndex: "lastWorkingDate" },
        {
          title: "Status",
          dataIndex: "approveStatus",
          render: (value: string | null) => value?.trim() || "—",
        },
        {
          title: "Stage",
          dataIndex: "stage",
          render: (value: string) => <StageTag stage={value} />,
        },
        {
          title: "Closed",
          dataIndex: "isClosed",
          render: (value: boolean) => (value ? "Yes" : "No"),
        },
      ]}
    />
  );
}

export function CaseTerminationTable({
  employerId,
  queryScript,
  rows,
}: {
  employerId: number;
  queryScript: string;
  rows: Array<{
    terminationDetailId: number;
    approveStatus: string | null;
    stage: string;
    lastWorkingDate: string;
    createdDate: string;
    isClosed: boolean;
  }>;
}): React.JSX.Element {
  return (
    <DataTable
      queryScript={queryScript}
      rowKey="terminationDetailId"
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      pagination={false}
      columns={[
        {
          title: "Id",
          dataIndex: "terminationDetailId",
          render: (value: number) => (
            <EntityLink
              employerId={employerId}
              entity={{ kind: "separationTermination", terminationDetailId: value }}
            >
              {value}
            </EntityLink>
          ),
        },
        { title: "Created", dataIndex: "createdDate" },
        { title: "LWD", dataIndex: "lastWorkingDate" },
        {
          title: "Status",
          dataIndex: "approveStatus",
          render: (value: string | null) => value?.trim() || "—",
        },
        {
          title: "Stage",
          dataIndex: "stage",
          render: (value: string) => <StageTag stage={value} />,
        },
        {
          title: "Closed",
          dataIndex: "isClosed",
          render: (value: boolean) => (value ? "Yes" : "No"),
        },
      ]}
    />
  );
}

export function WorkflowTable({
  queryScript,
  rows,
}: {
  queryScript: string;
  rows: Array<{
    transId: number;
    requestType: string | null;
    approvalLevel: number | null;
    managerName: string | null;
    approveStatus: string | null;
    isDeleted: boolean;
    comments: string | null;
    createdDate: string;
  }>;
}): React.JSX.Element {
  return (
    <DataTable
      queryScript={queryScript}
      rowKey="transId"
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      pagination={false}
      columns={[
        { title: "Id", dataIndex: "transId" },
        { title: "Type", dataIndex: "requestType" },
        { title: "Level", dataIndex: "approvalLevel" },
        { title: "Manager", dataIndex: "managerName" },
        {
          title: "Status",
          dataIndex: "approveStatus",
          render: (value: string | null) => workflowStatusLabel(value),
        },
        {
          title: "Deleted",
          dataIndex: "isDeleted",
          render: (value: boolean) => (value ? <Tag>Deleted</Tag> : "No"),
        },
        { title: "Comments", dataIndex: "comments" },
        { title: "Created", dataIndex: "createdDate" },
      ]}
    />
  );
}

export function ClearanceDetailTable({
  queryScript,
  rows,
}: {
  queryScript: string;
  rows: Array<{
    activityDetailId: number;
    activityName: string | null;
    ownerName: string | null;
    dueDate: string;
    approveStatus: string | null;
    comments: string | null;
    recoveryAmount: number | null;
    onHold: string | null;
    reInitiateReason: string | null;
  }>;
}): React.JSX.Element {
  return (
    <DataTable
      queryScript={queryScript}
      rowKey="activityDetailId"
      dataSource={rows}
      size="small"
      scroll={{ x: "max-content" }}
      pagination={false}
      columns={[
        { title: "Id", dataIndex: "activityDetailId" },
        { title: "Activity", dataIndex: "activityName" },
        { title: "Owner", dataIndex: "ownerName" },
        { title: "Due", dataIndex: "dueDate" },
        {
          title: "Status",
          dataIndex: "approveStatus",
          render: (value: string | null) => clearanceStatusLabel(value),
        },
        { title: "Comments", dataIndex: "comments" },
        { title: "Recovery", dataIndex: "recoveryAmount" },
        {
          title: "Hold",
          dataIndex: "onHold",
          render: (value: string | null) => (value === "H" ? "On hold" : value || "—"),
        },
        { title: "Re-initiate", dataIndex: "reInitiateReason" },
      ]}
    />
  );
}
