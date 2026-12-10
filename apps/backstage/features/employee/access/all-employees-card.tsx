"use client";

import { Alert, Card, Descriptions, Space, Tag } from "antd";
import { useRouter } from "next/navigation";
import type { AllEmployeesAccess } from "@hrms/db";
import {
  canGrantAllEmployees,
  canRevokeAllEmployees,
  grantAllEmployeesDisabledReason,
  revokeAllEmployeesDisabledReason,
} from "@/features/employee/access/all-employees-actions";
import {
  commitGrantAllEmployees,
  commitRevokeAllEmployees,
  previewGrantAllEmployees,
  previewRevokeAllEmployees,
} from "@/features/employee/access/mutations";
import { ConfirmWriteModal } from "@/shared/ui";

function ynTag(value: boolean, yesLabel = "Y", noLabel = "N"): React.JSX.Element {
  return value ? (
    <Tag color="green">{yesLabel}</Tag>
  ) : (
    <Tag>{noLabel}</Tag>
  );
}

export function AllEmployeesCard({
  employerId,
  employmentNumber,
  access,
  writesEnabled,
}: {
  employerId: number;
  employmentNumber: string;
  access: AllEmployeesAccess;
  writesEnabled: boolean;
}): React.JSX.Element {
  const router = useRouter();
  const canGrant = canGrantAllEmployees(writesEnabled, access);
  const canRevoke = canRevokeAllEmployees(writesEnabled, access);
  const grantDisabledReason = grantAllEmployeesDisabledReason(
    writesEnabled,
    access,
  );
  const revokeDisabledReason = revokeAllEmployeesDisabledReason(
    writesEnabled,
    access,
  );

  return (
    <Card className="mb-4" title="My Details — All Employees">
      {!access.roleHasMyDetailsPage && access.roleId != null ? (
        <Alert
          className="mb-4"
          showIcon
          type="warning"
          title="Role is missing My Details page mapping"
          description="Grant MenuId 5 (My Details) on the role before All Employees Active/Inactive flags can be saved. Use the left-menu grant tree or Roles."
        />
      ) : null}
      {access.hasAccess ? (
        <Alert
          className="mb-4"
          showIcon
          type="success"
          title="All Employees tab should be visible"
          description="My Details shows All Employees when StatusFlags.Active or Inactive is Y for this logged-in user (TRollWisePageAccess tab 59). Re-login required after changes."
        />
      ) : (
        <Alert
          className="mb-4"
          showIcon
          type="info"
          title="All Employees tab is hidden"
          description="Grant adds this EmployeeId to the role’s TRollWisePageAccess row for tab 59 (classic Employee Summary) and turns on Active/Inactive when both are off."
        />
      )}
      <Descriptions
        bordered
        className="mb-4"
        column={2}
        size="small"
        items={[
          {
            key: "hasAccess",
            label: "Has access",
            children: ynTag(access.hasAccess, "Yes", "No"),
          },
          {
            key: "listed",
            label: "In EmployeeIds",
            children: ynTag(access.employeeListed),
          },
          {
            key: "active",
            label: "ActiveFlag",
            children: ynTag(access.active),
          },
          {
            key: "inactive",
            label: "InActiveFlag",
            children: ynTag(access.inactive),
          },
          {
            key: "source",
            label: "Row source",
            children: access.row.source,
          },
          {
            key: "rolePage",
            label: "Role has My Details",
            children: ynTag(access.roleHasMyDetailsPage),
          },
          {
            key: "roleWisePageId",
            label: "RoleWisePageId",
            children: access.row.roleWisePageId ?? "—",
          },
          {
            key: "employeeIds",
            label: "EmployeeIds",
            children: access.row.employeeIds ?? "(null)",
          },
        ]}
      />
      <Space wrap>
        <ConfirmWriteModal
          buttonLabel="Grant All Employees"
          disabled={!canGrant}
          disabledReason={grantDisabledReason || undefined}
          title="Grant All Employees access"
          successMessage="All Employees access granted."
          previewAction={() =>
            previewGrantAllEmployees({ employerId, employmentNumber })
          }
          commitAction={commitGrantAllEmployees}
          onDone={() => {
            router.refresh();
          }}
        />
        <ConfirmWriteModal
          buttonLabel="Revoke All Employees"
          disabled={!canRevoke}
          disabledReason={revokeDisabledReason || undefined}
          title="Revoke All Employees access"
          successMessage="All Employees access revoked."
          previewAction={() =>
            previewRevokeAllEmployees({ employerId, employmentNumber })
          }
          commitAction={commitRevokeAllEmployees}
          onDone={() => {
            router.refresh();
          }}
        />
      </Space>
    </Card>
  );
}
