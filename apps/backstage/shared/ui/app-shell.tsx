"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import {
  ApartmentOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  ToolOutlined,
  MailOutlined,
  NotificationOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  AppstoreOutlined,
  FormOutlined,
  AuditOutlined,
  HistoryOutlined,
  LogoutOutlined,
  IdcardOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  ProfileOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Breadcrumb, Button, Layout, Menu, Tooltip, Typography } from "antd";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ConsoleQuickSearch } from "@/features/console/quick-search";
import { searchEmployerOptions } from "@/features/employer/picker/actions";
import { SearchSelect } from "@/shared/ui/search-select";
import { SiderUserMenu } from "@/shared/ui/sider-user-menu";
import { PageHelpTrigger } from "@/shared/ui/page-help";
import {
  ShellHeaderProvider,
  useShellEmployeeLabel,
  useShellHelpNotes,
} from "@/shared/ui/shell-header-context";
import { writesHelpNote } from "@/shared/ui/writes-help-note";
import {
  employee360Area,
  employee360Title,
} from "@/shared/ui/employee-360-path";

export type ShellEmployer = {
  employerId: number;
  employerName: string;
};

function moduleTitle(
  pathname: string,
  base: string,
  employers: ShellEmployer[],
  employerId: number,
): string {
  if (pathname.startsWith(`${base}/features`)) {
    return "Features";
  }
  if (pathname.startsWith(`${base}/ops-desk`)) {
    return "Ops Desk";
  }
  if (pathname.startsWith(`${base}/incident-trace`)) {
    return "Incident Trace";
  }
  if (pathname.startsWith(`${base}/error-trace`)) {
    return "Error Trace";
  }
  if (pathname.startsWith(`${base}/inspector`)) {
    return "Inspector";
  }
  if (pathname.startsWith(`${base}/logs`)) {
    return "Logs";
  }
  if (pathname.startsWith(`${base}/roles`)) {
    return "Roles";
  }
  if (pathname.startsWith(`${base}/menu`)) {
    return "Menu";
  }
  if (pathname.startsWith(`${base}/fields`)) {
    return "Fields";
  }
  if (pathname.startsWith(`${base}/master-data`)) {
    return "Master Data";
  }
  if (pathname.startsWith(`${base}/data-fix`)) {
    return "Data Fix";
  }
  if (pathname.startsWith(`${base}/workflows`)) {
    return "Workflows";
  }
  if (pathname.startsWith(`${base}/separation`)) {
    return "Separation";
  }
  if (pathname.startsWith(`${base}/email-triggers`)) {
    return "Email Triggers";
  }
  if (pathname.startsWith(`${base}/notifications`)) {
    return "Notifications";
  }
  if (pathname.startsWith(`${base}/uploads`)) {
    return "Bulk Uploads";
  }
  if (pathname.startsWith(`${base}/employees/`)) {
    const area = employee360Area(pathname, base);
    return area ? employee360Title(area) : "Profile";
  }
  if (pathname.startsWith(`${base}/employees`)) {
    return "Employees";
  }
  return (
    employers.find((employer) => employer.employerId === employerId)
      ?.employerName ?? "Employer"
  );
}

function subscribeShortcutLabel(): () => void {
  return () => {};
}

function getShortcutLabelSnapshot(): string {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘B" : "Ctrl+B";
}

function getShortcutLabelServerSnapshot(): string {
  return "Ctrl+B";
}

export function AppShell({
  employerId,
  employers,
  writesEnabled,
  userName,
  roles,
  environment,
  environments,
  children,
}: {
  employerId: number;
  employers: ShellEmployer[];
  writesEnabled: boolean;
  userName: string;
  roles: readonly string[];
  environment: string;
  environments: string[];
  children: React.ReactNode;
}): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const shortcutLabel = useSyncExternalStore(
    subscribeShortcutLabel,
    getShortcutLabelSnapshot,
    getShortcutLabelServerSnapshot,
  );
  const base = `/employers/${employerId}`;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "b"
      ) {
        return;
      }
      event.preventDefault();
      setCollapsed((current) => !current);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const selectedKey = pathname.startsWith(`${base}/features`)
    ? "features"
    : pathname.startsWith(`${base}/logs`)
    ? "logs"
    : pathname.startsWith(`${base}/ops-desk`)
      ? "ops-desk"
    : pathname.startsWith(`${base}/incident-trace`)
      ? "incident-trace"
    : pathname.startsWith(`${base}/error-trace`)
      ? "error-trace"
    : pathname.startsWith(`${base}/inspector`)
    ? "inspector"
    : pathname.startsWith(`${base}/menu`)
      ? "menu"
    : pathname.startsWith(`${base}/roles`)
      ? "roles"
      : pathname.startsWith(`${base}/fields`)
        ? "fields"
        : pathname.startsWith(`${base}/master-data`)
          ? "master-data"
          : pathname.startsWith(`${base}/data-fix`)
            ? "data-fix"
            : pathname.startsWith(`${base}/workflows`)
              ? "workflows"
              : pathname.startsWith(`${base}/separation`)
                ? "separation"
              : pathname.startsWith(`${base}/email-triggers`)
                ? "email-triggers"
                : pathname.startsWith(`${base}/notifications`)
                  ? "notifications"
                  : pathname.startsWith(`${base}/uploads`)
                    ? "uploads"
                    : pathname.startsWith(`${base}/employees`)
                      ? "employees"
                      : "overview";
  const title = moduleTitle(pathname, base, employers, employerId);
  const [switcherQuery, setSwitcherQuery] = useState("");
  const [switcherOptions, setSwitcherOptions] = useState(employers);
  const loadSwitcher = useEffectEvent(async (value: string) => {
    try {
      const rows = await searchEmployerOptions(value);
      const current = employers.find((item) => item.employerId === employerId);
      const next =
        current && !rows.some((item) => item.employerId === current.employerId)
          ? [current, ...rows]
          : rows;
      setSwitcherOptions(next.length > 0 ? next : employers);
    } catch {
      setSwitcherOptions(employers);
    }
  });
  useEffect(() => {
    const handle = setTimeout(() => {
      void loadSwitcher(switcherQuery);
    }, 300);
    return () => clearTimeout(handle);
  }, [switcherQuery, employerId]);

  return (
    <ShellHeaderProvider>
      <Layout className="overflow-hidden" hasSider style={{ height: "100vh" }}>
        <Layout.Sider
          className="!h-full !bg-slate-50"
          classNames={{ body: "flex h-full min-h-0 flex-col overflow-hidden" }}
          collapsed={collapsed}
          collapsedWidth={64}
          collapsible
          theme="light"
          trigger={null}
          width={260}
        >
          <div
            className={`flex shrink-0 items-center gap-1 p-2 ${
              collapsed ? "justify-center" : ""
            }`}
          >
            {collapsed ? null : (
              <SearchSelect
                className="min-w-0 flex-1"
                filterOption={false}
                popupMatchSelectWidth={false}
                value={employerId}
                options={switcherOptions.map((employer) => ({
                  label: `${employer.employerName} (${employer.employerId})`,
                  value: employer.employerId,
                }))}
                onSearch={setSwitcherQuery}
                onChange={(nextId: number) => {
                  router.push(`/employers/${nextId}`);
                }}
              />
            )}
            <Tooltip
              placement="right"
              title={`${collapsed ? "Expand menu" : "Collapse menu"} (${shortcutLabel})`}
            >
              <Button
                aria-keyshortcuts="Control+B Meta+B"
                aria-label={collapsed ? "Expand menu" : "Collapse menu"}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                type="text"
                onClick={() => {
                  setCollapsed((current) => !current);
                }}
              />
            </Tooltip>
          </div>
          <Menu
            className="min-h-0 flex-1 overflow-y-auto !border-e-0 !bg-transparent"
            mode="inline"
            selectedKeys={[selectedKey]}
            items={[
              {
                key: "overview",
                icon: <SettingOutlined />,
                title: "Employer",
                label: <Link href={base}>Employer</Link>,
              },
              {
                key: "employees",
                icon: <UserOutlined />,
                title: "Employees",
                label: <Link href={`${base}/employees`}>Employees</Link>,
              },
              {
                key: "features",
                icon: <AppstoreOutlined />,
                title: "Features",
                label: <Link href={`${base}/features`}>Features</Link>,
              },
              {
                key: "ops-desk",
                icon: <ToolOutlined />,
                title: "Ops Desk",
                label: <Link href={`${base}/ops-desk`}>Ops Desk</Link>,
              },
              {
                key: "incident-trace",
                icon: <AuditOutlined />,
                title: "Incident Trace",
                label: (
                  <Link href={`${base}/incident-trace`}>Incident Trace</Link>
                ),
              },
              {
                key: "error-trace",
                icon: <FileSearchOutlined />,
                title: "Error Trace",
                label: <Link href={`${base}/error-trace`}>Error Trace</Link>,
              },
              {
                key: "roles",
                icon: <TeamOutlined />,
                title: "Roles",
                label: <Link href={`${base}/roles`}>Roles</Link>,
              },
              {
                key: "menu",
                icon: <MenuOutlined />,
                title: "Menu",
                label: <Link href={`${base}/menu`}>Menu</Link>,
              },
              {
                key: "fields",
                icon: <FormOutlined />,
                title: "Fields",
                label: <Link href={`${base}/fields`}>Fields</Link>,
              },
              {
                key: "master-data",
                icon: <DatabaseOutlined />,
                title: "Master Data",
                label: <Link href={`${base}/master-data`}>Master Data</Link>,
              },
              {
                key: "data-fix",
                icon: <ToolOutlined />,
                title: "Data Fix",
                label: <Link href={`${base}/data-fix`}>Data Fix</Link>,
              },
              {
                key: "workflows",
                icon: <ApartmentOutlined />,
                title: "Workflows",
                label: <Link href={`${base}/workflows`}>Workflows</Link>,
              },
              {
                key: "separation",
                icon: <LogoutOutlined />,
                title: "Separation",
                label: <Link href={`${base}/separation`}>Separation</Link>,
              },
              {
                key: "email-triggers",
                icon: <MailOutlined />,
                title: "Email Triggers",
                label: (
                  <Link href={`${base}/email-triggers`}>Email Triggers</Link>
                ),
              },
              {
                key: "notifications",
                icon: <NotificationOutlined />,
                title: "Notifications",
                label: (
                  <Link href={`${base}/notifications`}>Notifications</Link>
                ),
              },
              {
                key: "uploads",
                icon: <CloudUploadOutlined />,
                title: "Bulk Uploads",
                label: <Link href={`${base}/uploads`}>Bulk Uploads</Link>,
              },
              {
                key: "inspector",
                icon: <FileSearchOutlined />,
                title: "Inspector",
                label: <Link href={`${base}/inspector`}>Inspector</Link>,
              },
              {
                key: "logs",
                icon: <HistoryOutlined />,
                title: "Logs",
                label: <Link href={`${base}/logs`}>Logs</Link>,
              },
            ]}
          />
          <SiderUserMenu
            collapsed={collapsed}
            environment={environment}
            environments={environments}
            roles={roles}
            userName={userName}
            writesEnabled={writesEnabled}
          />
        </Layout.Sider>
        <Layout className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <ShellHeader
            employerId={employerId}
            title={title}
            writesEnabled={writesEnabled}
          />
          <Layout.Content
            className="min-h-0 overflow-auto p-6"
            style={{ minHeight: 0, overflow: "auto" }}
          >
            {children}
          </Layout.Content>
        </Layout>
      </Layout>
    </ShellHeaderProvider>
  );
}

function ShellHeader({
  employerId,
  title,
  writesEnabled,
}: {
  employerId: number;
  title: string;
  writesEnabled: boolean;
}): React.JSX.Element {
  const employeeLabel = useShellEmployeeLabel();
  const helpNotes = useShellHelpNotes();
  const notes = [writesHelpNote(writesEnabled), ...helpNotes];

  return (
    <div className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-6">
      {employeeLabel ? (
        <Breadcrumb
          className="text-base font-medium [&_.ant-breadcrumb-link]:text-inherit"
          items={[
            {
              title: (
                <Link href={`/employers/${employerId}/employees`}>
                  Employees
                </Link>
              ),
            },
            { title },
            { title: employeeLabel },
          ]}
        />
      ) : (
        <Typography.Text className="text-base font-medium">
          {title}
        </Typography.Text>
      )}
      <PageHelpTrigger notes={notes} title={title} />
      <div className="ml-auto">
        <ConsoleQuickSearch compact employerId={employerId} />
      </div>
    </div>
  );
}

export function Employee360Nav({
  employerId,
  employmentNumber,
}: {
  employerId: number;
  employmentNumber: string;
}): React.JSX.Element {
  const pathname = usePathname();
  const base = `/employers/${employerId}/employees/${encodeURIComponent(employmentNumber)}`;
  const selectedKey =
    employee360Area(pathname, `/employers/${employerId}`) ?? "profile";

  return (
    <Menu
      className="mb-4"
      mode="horizontal"
      selectedKeys={[selectedKey]}
      items={[
        {
          key: "profile",
          icon: <IdcardOutlined />,
          label: <Link href={base}>Profile</Link>,
        },
        {
          key: "history",
          icon: <HistoryOutlined />,
          label: <Link href={`${base}/history`}>History</Link>,
        },
        {
          key: "change-requests",
          icon: <FileTextOutlined />,
          label: <Link href={`${base}/change-requests`}>Change requests</Link>,
        },
        {
          key: "sections",
          icon: <ProfileOutlined />,
          label: <Link href={`${base}/sections`}>Sections</Link>,
        },
        {
          key: "business-unit",
          icon: <ApartmentOutlined />,
          label: <Link href={`${base}/business-unit`}>Business unit</Link>,
        },
        {
          key: "login",
          icon: <UserOutlined />,
          label: <Link href={`${base}/login`}>Login</Link>,
        },
        {
          key: "access",
          icon: <TeamOutlined />,
          label: <Link href={`${base}/access`}>Access</Link>,
        },
        {
          key: "leave",
          icon: <SettingOutlined />,
          label: <Link href={`${base}/leave`}>Leave</Link>,
        },
        {
          key: "approvers",
          icon: <AuditOutlined />,
          label: <Link href={`${base}/approvers`}>Approvers</Link>,
        },
        {
          key: "separation",
          icon: <LogoutOutlined />,
          label: <Link href={`${base}/separation`}>Separation</Link>,
        },
      ]}
    />
  );
}
