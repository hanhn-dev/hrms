"use client";

import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { CloseOutlined, HistoryOutlined, SearchOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Checkbox, Input, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import Link from "next/link";
import { describeErrorOrigin } from "@/features/employer/error-trace/origin";
import {
  commitErrorTraceSetup,
  previewErrorTraceSetup,
} from "@/features/employer/error-trace/mutations";
import {
  searchErrorTraceCatalog,
  searchErrorTraceWithLocalFallback,
  type ErrorTraceSearchResult,
} from "@/features/employer/error-trace/queries";
import {
  EMPTY_RECENT_ERROR_SEARCHES,
  forgetRecentErrorSearch,
  formatRecentErrorSearchLabel,
  getRecentErrorSearchSnapshot,
  rememberRecentErrorSearch,
  subscribeRecentErrorSearches,
  type RecentErrorSearch,
} from "@/features/employer/error-trace/recent-error-searches";
import { lookupReproduceRecipe } from "@/features/employer/error-trace/reproduce-recipes";
import { resolveSetupFeatures } from "@/features/employer/error-trace/resolve-setup-features";
import type { SetupSubjectCard } from "@/features/employer/error-trace/setup-types";
import type { ErrorLayer, ErrorTraceHit } from "@/features/employer/error-trace/types";
import { ConfirmWriteModal, HighlightMatch, Paragraph, Text, Title } from "@/shared/ui";

const LAYER_COLOR: Record<ErrorTraceHit["layer"], string> = {
  ui: "purple",
  api: "blue",
  database: "orange",
  unknown: "default",
};

const ORIGIN_FILTER_LAYERS = ["ui", "api", "database"] as const satisfies readonly ErrorLayer[];

type OriginLayerFilter = "all" | ErrorLayer;

function countHitsByLayer(hits: readonly ErrorTraceHit[]): Record<ErrorLayer, number> {
  const counts: Record<ErrorLayer, number> = {
    ui: 0,
    api: 0,
    database: 0,
    unknown: 0,
  };
  for (const hit of hits) {
    counts[hit.layer] += 1;
  }
  return counts;
}

function layerChipClass(active: boolean): string {
  return active
    ? "m-0 cursor-pointer ring-2 ring-slate-500 ring-offset-1 dark:ring-slate-300 dark:ring-offset-slate-900"
    : "m-0 cursor-pointer opacity-65 hover:opacity-100";
}

export function ErrorTracePanel({
  employerId,
  initialEmployee = null,
  writesEnabled,
  targetEnv,
}: {
  employerId: number;
  initialEmployee?: string | null;
  writesEnabled: boolean;
  targetEnv: string;
}): React.JSX.Element {
  const [query, setQuery] = useState("");
  const [employee, setEmployee] = useState(initialEmployee ?? "");
  const [exactMatch, setExactMatch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ErrorTraceSearchResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setupSubject, setSetupSubject] = useState<SetupSubjectCard | null>(null);
  const [layerFilter, setLayerFilter] = useState<OriginLayerFilter>("all");
  const recentSearches = useSyncExternalStore(
    subscribeRecentErrorSearches,
    getRecentErrorSearchSnapshot,
    () => EMPTY_RECENT_ERROR_SEARCHES,
  );

  const allHits = result?.hits ?? [];
  const layerCounts = countHitsByLayer(allHits);
  const filteredHits =
    layerFilter === "all" ? allHits : allHits.filter((hit) => hit.layer === layerFilter);
  const selected = filteredHits.find((hit) => hit.id === selectedId) ?? null;
  const origin = selected ? describeErrorOrigin(selected) : null;
  const routing = selected
    ? resolveSetupFeatures({
        featureHint: selected.featureHint,
        path: selected.path,
        message: selected.message,
        procedureName: selected.procedureName,
        functionName: selected.functionName,
        employmentNumber: employee.trim() || null,
      })
    : null;
  const recipe =
    selected && routing
      ? lookupReproduceRecipe({
          message: selected.message,
          feature: routing.primaryFeature,
          subjectKind: routing.subjectKind,
          procedureName: selected.procedureName,
          functionName: selected.functionName,
          path: selected.path,
        })
      : null;

  async function runSearch(
    withLocalFallback: boolean,
    override?: {
      query: string;
      exactMatch: boolean;
      employmentNumber: string | null;
    },
  ): Promise<void> {
    const trimmed = (override?.query ?? query).trim();
    const nextExact = override?.exactMatch ?? exactMatch;
    const nextEmployee =
      override !== undefined ? (override.employmentNumber ?? "") : employee;
    if (trimmed.length < 2) {
      setError("Paste at least 2 characters of the client error message.");
      return;
    }
    if (override) {
      setQuery(override.query);
      setExactMatch(override.exactMatch);
      setEmployee(override.employmentNumber ?? "");
    }
    setLoading(true);
    setError(null);
    setSetupSubject(null);
    try {
      const input = { query: trimmed, exactMatch: nextExact };
      const next = withLocalFallback
        ? await searchErrorTraceWithLocalFallback(input)
        : await searchErrorTraceCatalog(input);
      setResult(next);
      setLayerFilter("all");
      setSelectedId(next.hits[0]?.id ?? null);
      rememberRecentErrorSearch({
        query: trimmed,
        exactMatch: nextExact,
        employmentNumber: nextEmployee.trim() || null,
      });
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  function restoreRecent(entry: RecentErrorSearch): void {
    void runSearch(false, {
      query: entry.criteria.query,
      exactMatch: entry.criteria.exactMatch,
      employmentNumber: entry.criteria.employmentNumber,
    });
  }

  function dismissRecent(entry: RecentErrorSearch, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    forgetRecentErrorSearch(entry.id);
  }

  function applyLayerFilter(next: OriginLayerFilter, hits: readonly ErrorTraceHit[]): void {
    setLayerFilter(next);
    setSetupSubject(null);
    const visible = next === "all" ? hits : hits.filter((hit) => hit.layer === next);
    if (selectedId && visible.some((hit) => hit.id === selectedId)) {
      return;
    }
    setSelectedId(visible[0]?.id ?? null);
  }

  const columns: ColumnsType<ErrorTraceHit> = [
    {
      title: "Origin",
      key: "origin",
      width: 240,
      render: (_value, row) => {
        const item = describeErrorOrigin(row);
        return (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <Tag className="m-0 shrink-0" color={LAYER_COLOR[row.layer]}>
                {row.layer}
              </Tag>
              <span className="truncate font-medium">{item.name}</span>
            </div>
            <Text type="secondary">{item.kind}</Text>
          </div>
        );
      },
    },
    {
      title: "Error",
      dataIndex: "message",
      ellipsis: true,
      render: (message: string, row) => (
        <div className="min-w-0">
          <div className="line-clamp-2 whitespace-normal">
            <HighlightMatch query={query} text={message} />
          </div>
          <div className="truncate text-xs text-slate-500 dark:text-slate-400">
            {row.path}:{row.line}
          </div>
        </div>
      ),
    },
  ];

  const resultSummary =
    result && !result.catalogError
      ? `${
          layerFilter === "all"
            ? `${allHits.length} origin${allHits.length === 1 ? "" : "s"}`
            : `${filteredHits.length} of ${allHits.length}`
        }${result.exactMatch ? " · exact" : ""}${
          result.catalogEntryCount != null ? ` · ${result.catalogEntryCount} indexed` : ""
        }`
      : null;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <Card size="small" title="Search" className="shadow-sm">
          <div className="flex flex-col gap-3">
            <label className="block">
              <span className="mb-1 block text-sm text-slate-600 dark:text-slate-300">
                Client error message
              </span>
              <Input.TextArea
                autoSize={{ minRows: 3, maxRows: 6 }}
                onChange={(event) => setQuery(event.target.value)}
                placeholder='Paste the error the client reported, e.g. "Record already exists"'
                value={query}
              />
            </label>

            {recentSearches.length > 0 ? (
              <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-900/50">
                <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-600 dark:text-slate-400">
                  <HistoryOutlined />
                  <span>Recent searches</span>
                </div>
                <ul className="m-0 max-h-36 list-none overflow-y-auto p-0">
                  {recentSearches.map((entry) => {
                    const label = formatRecentErrorSearchLabel(entry.criteria);
                    return (
                      <li key={entry.id}>
                        <div className="flex items-center gap-1 px-1">
                          <button
                            className="min-w-0 flex-1 truncate rounded px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
                            disabled={loading}
                            title={label}
                            type="button"
                            onClick={() => restoreRecent(entry)}
                          >
                            {label}
                          </button>
                          <Tooltip title="Remove from recent">
                            <Button
                              aria-label="Remove from recent"
                              disabled={loading}
                              icon={<CloseOutlined />}
                              size="small"
                              type="text"
                              onClick={(event) => dismissRecent(entry, event)}
                            />
                          </Tooltip>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600 dark:text-slate-300">
                Employment number
                <span className="font-normal text-slate-400"> (optional)</span>
              </span>
              <Input
                allowClear
                onChange={(event) => setEmployee(event.target.value)}
                placeholder="Auto-picks an active employee when needed"
                value={employee}
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                icon={<SearchOutlined />}
                loading={loading}
                type="primary"
                onClick={() => {
                  void runSearch(false);
                }}
              >
                Trace error
              </Button>
              <Button
                loading={loading}
                onClick={() => {
                  void runSearch(true);
                }}
              >
                Trace + local scan
              </Button>
              <Checkbox
                checked={exactMatch}
                onChange={(event) => setExactMatch(event.target.checked)}
              >
                Exact match
              </Checkbox>
            </div>

            {error ? <Alert showIcon title={error} type="error" /> : null}
            {result?.catalogError ? (
              <Alert showIcon title={result.catalogError} type="warning" />
            ) : null}
            {result?.liveNotes.map((note) => (
              <Alert key={note} showIcon title={note} type="info" />
            ))}
          </div>
        </Card>

        <Card
          size="small"
          className="shadow-sm"
          title="Origins"
          extra={
            resultSummary ? (
              <Text type="secondary" className="text-xs">
                {resultSummary}
              </Text>
            ) : null
          }
        >
          {allHits.length > 0 ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Text type="secondary" className="text-sm">
                Origin
              </Text>
              <Tag
                className={layerChipClass(layerFilter === "all")}
                onClick={() => applyLayerFilter("all", allHits)}
              >
                all ({allHits.length})
              </Tag>
              {ORIGIN_FILTER_LAYERS.map((layer) => (
                <Tag
                  key={layer}
                  color={LAYER_COLOR[layer]}
                  className={layerChipClass(layerFilter === layer)}
                  onClick={() =>
                    applyLayerFilter(layerFilter === layer ? "all" : layer, allHits)
                  }
                >
                  {layer} ({layerCounts[layer]})
                </Tag>
              ))}
              {layerCounts.unknown > 0 ? (
                <Tag
                  color={LAYER_COLOR.unknown}
                  className={layerChipClass(layerFilter === "unknown")}
                  onClick={() =>
                    applyLayerFilter(layerFilter === "unknown" ? "all" : "unknown", allHits)
                  }
                >
                  unknown ({layerCounts.unknown})
                </Tag>
              ) : null}
            </div>
          ) : null}

          <div className="min-w-0 overflow-hidden rounded-md border border-slate-200 dark:border-slate-600">
            <Table<ErrorTraceHit>
              columns={columns}
              dataSource={filteredHits}
              loading={loading}
              locale={{ emptyText: "Paste a client error and click Trace error." }}
              onRow={(record) => ({
                onClick: () => {
                  setSelectedId(record.id);
                  setSetupSubject(null);
                },
                className:
                  record.id === selectedId
                    ? "cursor-pointer !bg-blue-50 dark:!bg-blue-950/40"
                    : "cursor-pointer",
              })}
              pagination={{ pageSize: 15, hideOnSinglePage: true, size: "small" }}
              rowKey="id"
              size="small"
              tableLayout="fixed"
            />
          </div>
        </Card>
      </div>

      <Card
        size="small"
        title="Trace details"
        className="shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
      >
        {selected && origin && routing && recipe ? (
          <div className="flex min-w-0 flex-col gap-4">
            <section className="flex flex-col gap-2">
              <Title level={5} className="!mb-0">
                Where it comes from
              </Title>
              <div className="flex flex-wrap items-center gap-2">
                <Tag color={LAYER_COLOR[origin.layer]}>{origin.layer}</Tag>
                {routing.primaryFeature ? (
                  <Tag color="geekblue">{routing.primaryFeature}</Tag>
                ) : (
                  <Tag>feature unknown</Tag>
                )}
              </div>
              <div>
                <Text strong>{origin.name}</Text>
                <div>
                  <Text type="secondary">{origin.kind}</Text>
                </div>
                <Text className="break-all text-xs" type="secondary">
                  {origin.path}:{origin.line}
                </Text>
              </div>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border border-slate-700 bg-slate-950 p-3 text-xs text-slate-100">
                {selected.conditionExcerpt || selected.snippet}
              </pre>
            </section>

            <section className="flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-600">
              <Title level={5} className="!mb-0">
                Data setup to reproduce
              </Title>
              <Paragraph className="!mb-0">
                <Text type="secondary">Feature for setup · </Text>
                <Text strong>{routing.willApplyLabel}</Text>
              </Paragraph>
              <Paragraph className="!mb-0 text-sm">{recipe.whyItFires}</Paragraph>
              {selected.conditionSummary ? (
                <Text type="secondary" className="text-sm">
                  {selected.conditionSummary}
                </Text>
              ) : null}

              {!writesEnabled ? (
                <Alert
                  showIcon
                  type="info"
                  title={`Writes disabled for ${targetEnv}. Switch cookie to DEV/QA/UAT to use Setup data.`}
                />
              ) : null}

              <ConfirmWriteModal
                title={`Setup data · ${routing.willApplyLabel}`}
                buttonLabel="Setup data"
                disabled={!writesEnabled}
                disabledReason={!writesEnabled ? `Writes disabled for ${targetEnv}.` : undefined}
                previewAction={() =>
                  previewErrorTraceSetup({
                    employerId,
                    employmentNumber: employee.trim() || null,
                    sourceEnv: "REPLICA",
                    hit: {
                      message: selected.message,
                      path: selected.path,
                      featureHint: selected.featureHint,
                      procedureName: selected.procedureName,
                      functionName: selected.functionName,
                      conditionSummary: selected.conditionSummary,
                    },
                  })
                }
                commitAction={async (token) => {
                  const committed = await commitErrorTraceSetup(token);
                  setSetupSubject(committed.subject);
                  if (committed.subject.employmentNumber) {
                    setEmployee(committed.subject.employmentNumber);
                  }
                  return {
                    after: committed.after,
                    note: committed.note,
                  };
                }}
                successMessage="Setup data applied on the target environment."
              />
            </section>

            <section className="flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-600">
              {setupSubject ? (
                <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/50">
                  <Title level={5} className="!mb-2">
                    Subject ready
                  </Title>
                  <dl className="m-0 grid gap-1 text-sm">
                    <div>
                      <Text type="secondary">Environment · </Text>
                      <Text strong>
                        {setupSubject.sourceEnv} → {setupSubject.targetEnv}
                      </Text>
                    </div>
                    <div>
                      <Text type="secondary">Applied · </Text>
                      <Text strong>{setupSubject.willApplyLabel}</Text>
                    </div>
                    <div>
                      <Text type="secondary">Employer ID · </Text>
                      <Text strong>{setupSubject.employerId}</Text>
                    </div>
                    {setupSubject.employmentNumber ? (
                      <div>
                        <Text type="secondary">Employment number · </Text>
                        <Text strong>{setupSubject.employmentNumber}</Text>
                      </div>
                    ) : null}
                    {setupSubject.employeeId != null ? (
                      <div>
                        <Text type="secondary">Employee ID · </Text>
                        <Text strong>{setupSubject.employeeId}</Text>
                      </div>
                    ) : null}
                    {setupSubject.fullName ? (
                      <div>
                        <Text type="secondary">Name · </Text>
                        <Text strong>{setupSubject.fullName}</Text>
                      </div>
                    ) : null}
                    {setupSubject.workEmail ? (
                      <div>
                        <Text type="secondary">Email · </Text>
                        <Text>{setupSubject.workEmail}</Text>
                      </div>
                    ) : null}
                  </dl>
                  <Title level={5} className="!mb-2 !mt-3">
                    Do this in HRMS
                  </Title>
                  <ol className="mb-0 list-decimal space-y-1 pl-5 text-sm">
                    {setupSubject.recipe.hrmsSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  {setupSubject.packageNotes.length > 0 ? (
                    <Alert
                      className="mt-3"
                      showIcon
                      type="warning"
                      title="Package notes"
                      description={
                        <ul className="mb-0 list-disc pl-4">
                          {setupSubject.packageNotes.map((note) => (
                            <li key={note}>{note}</li>
                          ))}
                        </ul>
                      }
                    />
                  ) : null}
                </div>
              ) : (
                <div>
                  <Text strong className="mb-1 block">
                    Do this in HRMS (after Setup data)
                  </Text>
                  <ol className="mb-0 list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                    {recipe.hrmsSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </section>

            <section className="border-t border-slate-200 pt-4 dark:border-slate-600">
              <Text strong className="mb-2 block">
                Related tools
              </Text>
              <ul className="m-0 space-y-2 p-0 text-sm">
                <li className="list-none">
                  <Link
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    href={
                      routing.primaryFeature
                        ? `/employers/${employerId}/ops-desk?feature=${encodeURIComponent(routing.primaryFeature)}${
                            employee.trim()
                              ? `&employee=${encodeURIComponent(employee.trim())}`
                              : ""
                          }`
                        : `/employers/${employerId}/ops-desk${
                            employee.trim()
                              ? `?employee=${encodeURIComponent(employee.trim())}`
                              : ""
                          }`
                    }
                  >
                    Ops Desk
                  </Link>
                  <div className="text-slate-500">Full package picker and diagnostics.</div>
                </li>
                <li className="list-none">
                  <Link
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    href={`/employers/${employerId}/data-fix`}
                  >
                    Data Fix
                  </Link>
                  <div className="text-slate-500">Edit allowlisted rows if the pack left gaps.</div>
                </li>
                <li className="list-none">
                  <Link
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    href={`/employers/${employerId}/inspector?tab=sql`}
                  >
                    Inspector · SQL
                  </Link>
                  <div className="text-slate-500">Verify subject rows on the lower environment.</div>
                </li>
              </ul>
            </section>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center dark:border-slate-600 dark:bg-slate-900/40">
            <Text type="secondary">
              Trace a client error, then click a row to see the origin and set up data for that
              feature.
            </Text>
          </div>
        )}
      </Card>
    </div>
  );
}
