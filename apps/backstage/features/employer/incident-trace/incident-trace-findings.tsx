"use client";

import { Button, Space, Table, Tag, Typography } from "antd";
import Link from "next/link";
import type { Finding, FindingSeverity } from "@hrms/db";
import { formatDate } from "@/shared/format-date";


function displayEvidence(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return formatDate(value);
  }
  return value.replace(
    /\d{4}-\d{2}-\d{2}T[\d:.]+Z/g,
    (match) => formatDate(match),
  );
}

const SEVERITY_COLOR: Record<FindingSeverity, string> = {
  critical: "red",
  warning: "gold",
  info: "blue",
  ok: "green",
};

export function IncidentTraceFindings({
  findings,
}: {
  findings: Finding[];
}): React.JSX.Element {
  return (
    <Table
      rowKey="id"
      size="small"
      pagination={false}
      scroll={{ x: "max-content" }}
      dataSource={findings}
      columns={[
        {
          title: "Severity",
          dataIndex: "severity",
          width: 110,
          render: (severity: FindingSeverity) => (
            <Tag color={SEVERITY_COLOR[severity]}>{severity}</Tag>
          ),
        },
        {
          title: "Feature",
          dataIndex: "feature",
          width: 120,
          render: (feature: string) => <Tag>{feature}</Tag>,
        },
        {
          title: "Finding",
          dataIndex: "title",
          width: 420,
          render: (_title: string, row: Finding) => (
            <Space orientation="vertical" size={4}>
              <Typography.Text strong>{row.title}</Typography.Text>
              <Typography.Text type="secondary">{row.summary}</Typography.Text>
              {row.evidence.length > 0 ? (
                <ul className="mb-0 pl-4">
                  {row.evidence.map((item) => (
                    <li key={`${row.id}:${item.label}:${item.value}`}>
                      <Typography.Text>
                        {item.label}: {displayEvidence(item.value)}
                      </Typography.Text>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Space>
          ),
        },
        {
          title: "Open",
          key: "links",
          width: 200,
          fixed: "right",
          render: (_value: unknown, row: Finding) => (
            <Space orientation="vertical" size={4}>
              {row.links.map((link) => (
                <Link key={`${row.id}:${link.href}:${link.label}`} href={link.href}>
                  {link.label}
                </Link>
              ))}
              {row.copyText ? (
                <Button
                  size="small"
                  onClick={() => {
                    void navigator.clipboard.writeText(row.copyText ?? "");
                  }}
                >
                  Copy
                </Button>
              ) : null}
            </Space>
          ),
        },
      ]}
    />
  );
}
