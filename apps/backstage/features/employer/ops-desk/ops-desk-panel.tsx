"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import type { CheckboxChangeEvent } from "antd/es/checkbox";
import type { Finding, ReproFeatureId, ReproPackage } from "@hrms/db";
import { listReproPackLabels } from "@/features/employer/ops-desk/pack-labels";
import {
  analyzeOpsDesk,
  type OpsDeskAnalyzeResult,
} from "@/features/employer/ops-desk/queries";
import {
  commitOpsDeskReproduce,
  previewOpsDeskReproduce,
} from "@/features/employer/ops-desk/mutations";
import { IncidentTraceFindings } from "@/features/employer/incident-trace/incident-trace-findings";
import { ConfirmWriteModal } from "@/shared/ui";

const PACK_OPTIONS = listReproPackLabels();

export function OpsDeskPanel({
  employerId,
  initialEmployee,
  initialFeature,
  writesEnabled,
  targetEnv,
}: {
  employerId: number;
  initialEmployee: string | null;
  initialFeature: string | null;
  writesEnabled: boolean;
  targetEnv: string;
}): React.JSX.Element {
  const [paste, setPaste] = useState("");
  const [employee, setEmployee] = useState(initialEmployee ?? "");
  const [sourceEnv, setSourceEnv] = useState("REPLICA");
  const defaultFeatures: ReproFeatureId[] = initialFeature
    ? ["identity", initialFeature as ReproFeatureId]
    : ["identity", "login", "access"];
  const [features, setFeatures] = useState<ReproFeatureId[]>(defaultFeatures);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OpsDeskAnalyzeResult | null>(null);
  const [selectedPackages, setSelectedPackages] = useState<ReproPackage[]>([]);
  async function onAnalyze(): Promise<void> {
    setAnalyzing(true);
    setError(null);
    try {
      const next = await analyzeOpsDesk({
        employerId,
        paste,
        employee: employee.trim() || null,
        features,
        sourceEnv,
      });
      setResult(next);
      setSelectedPackages(next.packages);
      if (next.employmentNumber && !employee.trim()) {
        setEmployee(next.employmentNumber);
      }
    } catch (err) {
      setResult(null);
      setSelectedPackages([]);
      setError(err instanceof Error ? err.message : "Analyze failed.");
    } finally {
      setAnalyzing(false);
    }
  }

  function toggleFeature(feature: ReproFeatureId, checked: boolean): void {
    setFeatures((current) => {
      if (checked) {
        return current.includes(feature) ? current : [...current, feature];
      }
      if (feature === "identity") {
        return current;
      }
      return current.filter((item) => item !== feature);
    });
  }

  function togglePackage(feature: string, checked: boolean): void {
    if (!result) {
      return;
    }
    if (checked) {
      const pack = result.packages.find((item) => item.feature === feature);
      if (pack && !selectedPackages.some((item) => item.feature === feature)) {
        setSelectedPackages([...selectedPackages, pack]);
      }
      return;
    }
    setSelectedPackages(selectedPackages.filter((item) => item.feature !== feature));
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card size="small" title="Intake">
        <Tabs
          defaultActiveKey="graylog"
          items={[
            {
              key: "graylog",
              label: "Graylog",
              children: (
                <Space orientation="vertical" size={12} className="w-full">
                  <div>
                    <Typography.Text type="secondary">Paste</Typography.Text>
                    <Input.TextArea
                      rows={8}
                      value={paste}
                      onChange={(event) => setPaste(event.target.value)}
                      placeholder="Paste the Graylog error message, parameters, and stack…"
                    />
                  </div>
                  <Space wrap>
                    <Input
                      style={{ width: 220 }}
                      value={employee}
                      onChange={(event) => setEmployee(event.target.value)}
                      placeholder="Employment number"
                      allowClear
                    />
                    <Input
                      style={{ width: 160 }}
                      value={sourceEnv}
                      onChange={(event) =>
                        setSourceEnv(event.target.value.toUpperCase())
                      }
                      placeholder="Source env"
                    />
                    <Typography.Text type="secondary">
                      Target (cookie): {targetEnv}
                    </Typography.Text>
                  </Space>
                  <div>
                    <Typography.Text type="secondary">
                      Packages to consider
                    </Typography.Text>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {PACK_OPTIONS.map((option) => (
                        <Checkbox
                          key={option.feature}
                          checked={features.includes(option.feature)}
                          disabled={option.feature === "identity"}
                          onChange={(event: CheckboxChangeEvent) =>
                            toggleFeature(option.feature, event.target.checked)
                          }
                        >
                          {option.label}
                        </Checkbox>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="primary"
                    loading={analyzing}
                    onClick={() => void onAnalyze()}
                  >
                    Analyze
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {error ? <Alert type="error" showIcon title={error} /> : null}

      {result ? (
        <>
          <Card size="small" title="Parsed hints">
            <Space wrap size={[8, 8]}>
              <Tag>Employer {result.employerId}</Tag>
              <Tag>
                Employee {result.employmentNumber ?? result.parsed.employeeId ?? "—"}
              </Tag>
              {result.parsed.procedureName ? (
                <Tag color="blue">{result.parsed.procedureName}</Tag>
              ) : null}
              {result.parsed.featureHints.map((hint) => (
                <Tag key={hint} color="purple">
                  {hint}
                </Tag>
              ))}
              <Tag>
                Exceptions {result.exceptionCount} · SQL errors {result.sqlErrorCount}
              </Tag>
              <Tag>
                {result.sourceEnv} → {result.targetEnv}
              </Tag>
            </Space>
            {result.parsed.needsOverride.length > 0 ? (
              <Alert
                className="mt-3"
                type="warning"
                showIcon
                title={`Override needed: ${result.parsed.needsOverride.join(", ")}`}
              />
            ) : null}
          </Card>

          <Card size="small" title="Findings">
            <IncidentTraceFindings findings={result.findings as Finding[]} />
          </Card>

          <Card size="small" title="Tools">
            <Space wrap>
              {result.tools.map((tool) => (
                <Link key={tool.href} href={tool.href}>
                  {tool.label}
                </Link>
              ))}
            </Space>
          </Card>

          <Card size="small" title="Reproduce">
            <Space orientation="vertical" size={12} className="w-full">
              {!writesEnabled ? (
                <Alert
                  type="info"
                  showIcon
                  title="Writes are disabled for this environment. Switch the cookie to DEV/QA/UAT with writes enabled to apply a repro package."
                />
              ) : null}
              <div className="flex flex-wrap gap-3">
                {result.packages.map((pack) => (
                  <Checkbox
                    key={pack.feature}
                    checked={selectedPackages.some(
                      (item) => item.feature === pack.feature,
                    )}
                    onChange={(event: CheckboxChangeEvent) =>
                      togglePackage(pack.feature, event.target.checked)
                    }
                  >
                    {pack.label} ({pack.ops.length})
                  </Checkbox>
                ))}
              </div>
              {selectedPackages.map((pack) =>
                pack.notes.length > 0 ? (
                  <Alert
                    key={`notes-${pack.feature}`}
                    type="info"
                    showIcon
                    title={pack.label}
                    description={
                      <ul className="mb-0 pl-4">
                        {pack.notes.map((note) => (
                          <li key={note}>{note}</li>
                        ))}
                      </ul>
                    }
                  />
                ) : null,
              )}
              <Table
                size="small"
                pagination={false}
                rowKey={(row) => `${row.feature}:${row.table}:${JSON.stringify(row.naturalKey)}`}
                dataSource={selectedPackages.flatMap((pack) =>
                  pack.ops.map((op) => ({ ...op, feature: pack.feature })),
                )}
                columns={[
                  { title: "Feature", dataIndex: "feature", width: 120 },
                  { title: "Op", dataIndex: "op", width: 100 },
                  { title: "Table", dataIndex: "table", width: 200 },
                  {
                    title: "Key",
                    key: "key",
                    render: (_value, row) =>
                      Object.entries(row.naturalKey)
                        .map(([name, value]) => `${name}=${value ?? "NULL"}`)
                        .join(", "),
                  },
                  {
                    title: "Note",
                    dataIndex: "note",
                    render: (value: string | undefined) => value ?? "—",
                  },
                ]}
                scroll={{ x: "max-content" }}
              />
              <ConfirmWriteModal
                title="Apply repro packages"
                buttonLabel="Preview apply"
                disabled={!writesEnabled || selectedPackages.length === 0}
                disabledReason={
                  !writesEnabled
                    ? "Writes disabled for this environment."
                    : "Select at least one package."
                }
                previewAction={() =>
                  previewOpsDeskReproduce({
                    employerId: result.employerId,
                    employmentNumber: result.employmentNumber,
                    sourceEnv: result.sourceEnv,
                    packages: selectedPackages,
                  })
                }
                commitAction={commitOpsDeskReproduce}
                successMessage="Repro packages applied on the target environment."
              />
            </Space>
          </Card>
        </>
      ) : null}
    </div>
  );
}
