"use client";

import { LeftOutlined, RightOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Empty, Input, theme } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  employerInitials,
  isActiveFlag,
  pageCount,
  paletteIndex,
  rangeLabel,
} from "@/features/employer/picker/employer-list-model";
import type { EmployerListItem } from "@/features/employer/picker/queries";
import { listHref } from "@/shared/list-query";
import { HighlightMatch } from "@/shared/ui/highlight-match";
import { TableSqlButton } from "@/shared/ui/data-table-sql-button";

const SEARCH_DELAY_MS = 350;

function EmployerRow({
  employer,
  query,
  accent,
}: {
  employer: EmployerListItem;
  query: string;
  accent: { solid: string; soft: string };
}): React.JSX.Element {
  const { token } = theme.useToken();
  const active = isActiveFlag(employer.isActive);
  return (
    <li>
      <Link
        className="group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
        href={`/employers/${employer.employerId}`}
        style={{ color: "inherit", opacity: active ? 1 : 0.6 }}
      >
        <span
          aria-hidden
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold"
          style={{ background: accent.soft, color: accent.solid }}
        >
          {employerInitials(employer.employerName)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium" title={employer.employerName}>
            <HighlightMatch query={query} text={employer.employerName} />
          </span>
          <span className="block truncate text-xs opacity-60">
            Id <HighlightMatch query={query} text={String(employer.employerId)} /> ·{" "}
            {employer.employeeCount.toLocaleString("en-US")} employees
          </span>
        </span>
        <span
          aria-label={active ? "Active" : "Inactive"}
          className="size-2 shrink-0 rounded-full"
          role="img"
          style={{ background: active ? token.colorSuccess : token.colorTextQuaternary }}
          title={active ? "Active" : "Inactive"}
        />
        <RightOutlined
          className="text-[10px] opacity-0 transition-opacity group-hover:opacity-50"
        />
      </Link>
    </li>
  );
}

export function EmployerSidebar({
  employers,
  page,
  pageSize,
  queryScript,
  search,
  total,
}: {
  employers: EmployerListItem[];
  page: number;
  pageSize: number;
  queryScript: string;
  search: string;
  total: number;
}): React.JSX.Element {
  const { token } = theme.useToken();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(search);
  const pages = pageCount(total, pageSize);
  const accents = [
    { solid: token.blue6, soft: token.blue1 },
    { solid: token.purple6, soft: token.purple1 },
    { solid: token.green6, soft: token.green1 },
    { solid: token.orange6, soft: token.orange1 },
    { solid: token.cyan6, soft: token.cyan1 },
    { solid: token.magenta6, soft: token.magenta1 },
  ];

  useEffect(() => {
    const next = value.trim();
    if (next === search || (next.length === 1 && search === "")) {
      return;
    }
    const timer = setTimeout(() => {
      startTransition(() => {
        router.push(listHref("/employers", { pageSize, q: next }));
      });
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [value, search, pageSize, router]);

  function go(next: number): void {
    startTransition(() => {
      router.push(listHref("/employers", { page: next, pageSize, q: search }));
    });
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col p-4"
      style={{
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG * 1.5,
        boxShadow: token.boxShadowTertiary,
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <div>
          <div className="text-base font-semibold leading-tight">Employers</div>
          <div className="text-xs opacity-60">
            {total.toLocaleString("en-US")} {search === "" ? "in total" : "found"}
          </div>
        </div>
        <TableSqlButton script={queryScript} />
      </div>
      <Input
        allowClear
        aria-label="Search employers"
        className="mb-3"
        placeholder="Search name or id"
        prefix={<SearchOutlined />}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
      <div
        className="min-h-0 flex-1 overflow-y-auto pr-1 transition-opacity"
        style={{ opacity: pending ? 0.5 : 1 }}
      >
        {employers.length === 0 ? (
          <Empty description="No employers found." image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {employers.map((employer) => (
              <EmployerRow
                key={employer.employerId}
                accent={accents[paletteIndex(employer.employerId, accents.length)]!}
                employer={employer}
                query={search}
              />
            ))}
          </ul>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs" style={{ borderColor: token.colorBorderSecondary }}>
        <span className="tabular-nums opacity-60">{rangeLabel(page, pageSize, total)}</span>
        <span className="flex items-center gap-1">
          <Button
            aria-label="Previous page"
            disabled={page <= 1 || pending}
            icon={<LeftOutlined />}
            size="small"
            type="text"
            onClick={() => {
              go(page - 1);
            }}
          />
          <span className="tabular-nums opacity-60">
            {page}/{pages}
          </span>
          <Button
            aria-label="Next page"
            disabled={page >= pages || pending}
            icon={<RightOutlined />}
            size="small"
            type="text"
            onClick={() => {
              go(page + 1);
            }}
          />
        </span>
      </div>
    </div>
  );
}
