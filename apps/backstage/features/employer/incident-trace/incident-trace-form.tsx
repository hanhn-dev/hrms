"use client";

import { useState } from "react";
import { Button, Form, Input, Space } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchSelect } from "@/shared/ui";
import { opsDeskHref } from "@/features/employer/ops-desk/parse-query";
import {
  INCIDENT_FEATURES,
  incidentTraceHref,
  type IncidentTraceQuery,
} from "./parse-query";

export function IncidentTraceForm({
  employerId,
  query,
}: {
  employerId: number;
  query: IncidentTraceQuery;
}): React.JSX.Element {
  const router = useRouter();
  const [employee, setEmployee] = useState(query.employee ?? "");
  const [feature, setFeature] = useState(query.feature || "all");

  function runTrace(): void {
    router.push(
      incidentTraceHref(employerId, {
        employee: employee.trim() || null,
        feature,
      }),
    );
    router.refresh();
  }

  return (
    <Form layout="inline" onFinish={runTrace} className="flex flex-wrap gap-y-2">
      <Form.Item label="Employee">
        <Input
          allowClear
          placeholder="Employment number (optional)"
          value={employee}
          onChange={(event) => {
            setEmployee(event.target.value);
          }}
          style={{ width: 240, maxWidth: "100%" }}
        />
      </Form.Item>
      <Form.Item label="Feature">
        <SearchSelect
          value={feature}
          options={INCIDENT_FEATURES.map((item) => ({
            value: item.value,
            label: item.label,
          }))}
          onChange={(value: string) => {
            setFeature(value);
          }}
          style={{ width: 180, maxWidth: "100%" }}
        />
      </Form.Item>
      <Form.Item>
        <Space>
          <Button type="primary" htmlType="submit">
            Run trace
          </Button>
          <Link
            href={opsDeskHref(employerId, {
              employee: employee.trim() || null,
              feature: feature === "all" ? null : feature,
            })}
          >
            Open Ops Desk
          </Link>
        </Space>
      </Form.Item>
    </Form>
  );
}
