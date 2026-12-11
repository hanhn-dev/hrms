"use client";

import { useState } from "react";
import { Space, Typography } from "antd";
import { useRouter } from "next/navigation";
import {
  commitGrantRolePage,
  previewGrantRolePage,
} from "@/features/employer/roles/mutations";
import { searchGrantableRoleMenus } from "@/features/employer/roles/queries";
import { roleGrantOptionLabel } from "@/features/employer/roles/role-grant-label";
import { ConfirmWriteModal, SearchSelect } from "@/shared/ui";

export function RoleGrantPanel({
  employerId,
  roleId,
  writesEnabled,
}: {
  employerId: number;
  roleId: number;
  writesEnabled: boolean;
}): React.JSX.Element {
  const router = useRouter();
  const [menuId, setMenuId] = useState<number | null>(null);
  const [options, setOptions] = useState<Array<{ value: number; label: string }>>([]);

  async function loadOptions(value: string): Promise<void> {
    const page = await searchGrantableRoleMenus(employerId, roleId, value);
    setOptions(
      page.rows.map((row) => ({
        value: row.menuId,
        label: roleGrantOptionLabel(row),
      })),
    );
  }

  return (
    <Space orientation="vertical" size="small" className="mb-4" style={{ width: "100%" }}>
      <Typography.Text type="secondary">
        Grant a menu item to this role. Parent menus are included so the item can appear in HRMS.
        People on this role must sign out and sign in afterwards.
      </Typography.Text>
      <Space wrap>
        <SearchSelect
          allowClear
          disabled={!writesEnabled}
          filterOption={false}
          options={options}
          placeholder="Search this organization's menu"
          style={{ width: 360 }}
          value={menuId ?? undefined}
          onChange={(value: number | undefined) => {
            setMenuId(value ?? null);
          }}
          onOpenChange={(open) => {
            if (open) {
              void loadOptions("");
            }
          }}
          onSearch={(value) => {
            void loadOptions(value);
          }}
        />
        <ConfirmWriteModal
          buttonLabel="Grant menu item"
          disabled={!writesEnabled || menuId == null}
          disabledReason={writesEnabled ? "Choose a menu item." : "Writes are disabled."}
          previewAction={() =>
            previewGrantRolePage({
              employerId,
              roleId,
              menuId: menuId ?? 0,
            })
          }
          commitAction={commitGrantRolePage}
          successMessage="Menu item granted."
          title="Grant this menu item"
          onDone={() => {
            router.refresh();
          }}
        />
      </Space>
    </Space>
  );
}
