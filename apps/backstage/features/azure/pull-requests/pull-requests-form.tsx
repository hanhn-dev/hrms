"use client";

import { useState, useSyncExternalStore } from "react";

import { CloseOutlined, HistoryOutlined, SearchOutlined } from "@ant-design/icons";
import { App, Button, DatePicker, Input, Radio, Select, Tabs, Tooltip } from "antd";
import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import {
  emptyPullRequestSearchCriteria,
  PULL_REQUEST_STATUS_OPTIONS,
  WORK_ITEM_STATE_OPTIONS,
  WORK_ITEM_TYPE_OPTIONS,
  type PullRequestDateField,
  type PullRequestSearchCriteria,
} from "@hrms/azure-devops/criteria";
import { TeamMemberSelect } from "@/features/azure/people";
import { searchAzurePeople } from "@/features/azure/people/queries";
import {
  loadClosedOnQaWorkItemIds,
  loadPullRequestAreas,
  type PullRequestSearchOptions,
} from "@/features/azure/pull-requests/queries";
import {
  forgetRecentPullRequestSearch,
  formatRecentPullRequestSearchLabel,
  getRecentPullRequestSearchSnapshot,
  subscribeRecentPullRequestSearches,
  type RecentPullRequestSearch,
} from "@/features/azure/pull-requests/recent-pull-request-searches";
import { canSearchPullRequests } from "@/features/azure/pull-requests/search-criteria";
import {
  joinWorkItemIdTags,
  mergeWorkItemIdTags,
  splitWorkItemIdTags,
} from "@/features/azure/pull-requests/work-item-id-tags";
import { SearchSelect, Text } from "@/shared/ui";

const EMPTY_RECENT_SEARCHES: readonly RecentPullRequestSearch[] = [];

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-slate-600 dark:text-slate-300">{label}</span>
      {children}
    </label>
  );
}

function optionLabel(name: string, path: string, nameCounts: ReadonlyMap<string, number>): string {
  return (nameCounts.get(name) ?? 0) > 1 ? `${name} (${path})` : name;
}

/** Always include path so team names (e.g. Sprinter) stay visible and searchable. */
function sprintOptionLabel(name: string, path: string): string {
  return `${name} (${path})`;
}

export function PullRequestsForm({
  loading,
  options,
  onSubmit,
  onClear,
}: {
  loading: boolean;
  options: PullRequestSearchOptions;
  onSubmit: (criteria: PullRequestSearchCriteria) => void;
  onClear: () => void;
}): React.JSX.Element {
  const { message } = App.useApp();
  const [criteria, setCriteria] = useState<PullRequestSearchCriteria>(emptyPullRequestSearchCriteria());
  const [modules, setModules] = useState(options.modules);
  const [areasLoading, setAreasLoading] = useState(false);
  const [areasLoaded, setAreasLoaded] = useState(options.modules.length > 0);
  const [closedOnQaSprint, setClosedOnQaSprint] = useState<string | null>(null);
  const [closedOnQaLoading, setClosedOnQaLoading] = useState(false);
  const [workItemIdsOpen, setWorkItemIdsOpen] = useState(false);
  const recentSearches = useSyncExternalStore(
    subscribeRecentPullRequestSearches,
    getRecentPullRequestSearchSnapshot,
    () => EMPTY_RECENT_SEARCHES,
  );
  const recentSearchesWithIds = recentSearches.filter(
    (entry) => splitWorkItemIdTags(entry.criteria.workItemIds).length > 0,
  );
  const ready = canSearchPullRequests(criteria);

  function restoreRecent(entry: RecentPullRequestSearch): void {
    setCriteria(entry.criteria);
    setClosedOnQaSprint(null);
    setWorkItemIdsOpen(false);
    onSubmit(entry.criteria);
  }

  function dismissRecent(entry: RecentPullRequestSearch, event: React.MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    forgetRecentPullRequestSearch(entry.id);
  }

  const nameCounts = new Map<string, number>();
  for (const area of modules) {
      nameCounts.set(area.name, (nameCounts.get(area.name) ?? 0) + 1);
    }
  const moduleOptions = modules.map((area) => ({
      value: area.path,
      label: optionLabel(area.name, area.path, nameCounts),
    }));

  const closedOnQaSprintOptions = options.iterations.map((iteration) => ({
    value: iteration.path,
    label: sprintOptionLabel(iteration.name, iteration.path),
  }));

  function patch(partial: Partial<PullRequestSearchCriteria>): void {
    setCriteria((current) => ({ ...current, ...partial }));
  }

  function clear(): void {
    setCriteria(emptyPullRequestSearchCriteria());
    setClosedOnQaSprint(null);
    onClear();
  }

  async function ensureAreasLoaded(): Promise<void> {
    if (areasLoaded || areasLoading) {
      return;
    }
    setAreasLoading(true);
    try {
      setModules(await loadPullRequestAreas());
      setAreasLoaded(true);
    } catch {
      setModules([]);
    } finally {
      setAreasLoading(false);
    }
  }

  async function loadIdsFromSprint(iterationPath: string | null): Promise<void> {
    setClosedOnQaSprint(iterationPath);
    if (iterationPath == null || iterationPath.trim().length === 0) {
      return;
    }

    setClosedOnQaLoading(true);
    try {
      const result = await loadClosedOnQaWorkItemIds(iterationPath);
      if (result.ids.length === 0) {
        message.info("No Closed on QA PBIs or Issues in that sprint.");
        return;
      }
      setCriteria((current) => ({
        ...current,
        workItemIds: mergeWorkItemIdTags(current.workItemIds, result.ids),
      }));
      message.success(
        result.truncated
          ? `Added ${result.ids.length} work item IDs (result capped; refine the sprint if needed).`
          : `Added ${result.ids.length} work item ID${result.ids.length === 1 ? "" : "s"}.`,
      );
    } catch {
      message.error("Could not load Closed on QA work items for that sprint.");
    } finally {
      setClosedOnQaLoading(false);
    }
  }

  const rangeValue: [Dayjs | null, Dayjs | null] | null =
    criteria.dateFrom === null && criteria.dateTo === null
      ? null
      : [criteria.dateFrom ? dayjs(criteria.dateFrom) : null, criteria.dateTo ? dayjs(criteria.dateTo) : null];

  const workItemIdTags = (
    <div className="grid gap-3">
      <Field label="Work item IDs">
        <Select
          allowClear
          className="w-full"
          mode="tags"
          notFoundContent={null}
          open={recentSearchesWithIds.length > 0 ? workItemIdsOpen : false}
          placeholder="12345, 45678, 8910"
          popupRender={(menu) => (
            <div>
              {recentSearchesWithIds.length > 0 ? (
                <div className="border-b border-slate-200 py-1 dark:border-slate-700">
                  <div className="flex items-center gap-1 px-3 py-1 text-xs text-slate-500 dark:text-slate-400">
                    <HistoryOutlined />
                    <span>Recent searches</span>
                  </div>
                  <ul className="m-0 max-h-48 list-none overflow-y-auto p-0">
                    {recentSearchesWithIds.map((entry) => {
                      const label = formatRecentPullRequestSearchLabel(entry.criteria);
                      return (
                        <li key={entry.id}>
                          <div className="flex items-center gap-1 px-1">
                            <button
                              className="min-w-0 flex-1 truncate rounded px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                              disabled={loading}
                              title={label}
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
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
                                onMouseDown={(event) => event.preventDefault()}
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
              {menu}
            </div>
          )}
          suffix={null}
          tokenSeparators={[","]}
          value={splitWorkItemIdTags(criteria.workItemIds)}
          onChange={(tags: string[]) => patch({ workItemIds: joinWorkItemIdTags(tags) })}
          onOpenChange={(open) => {
            if (recentSearchesWithIds.length === 0) {
              setWorkItemIdsOpen(false);
              return;
            }
            setWorkItemIdsOpen(open);
          }}
        />
      </Field>
      <Field label="Load IDs from sprint">
        <SearchSelect
          allowClear
          className="w-full"
          loading={closedOnQaLoading}
          options={closedOnQaSprintOptions}
          placeholder="Done + Closed on QA PBIs and Issues"
          value={closedOnQaSprint}
          onChange={(value) => {
            void loadIdsFromSprint(value ?? null);
          }}
        />
      </Field>
    </div>
  );

  const workItemFields = (
    <div className="grid gap-3">
      {workItemIdTags}
      <Field label="Module">
        <SearchSelect
          allowClear
          className="w-full"
          loading={areasLoading}
          mode="multiple"
          options={moduleOptions}
          placeholder="Area path"
          value={[...criteria.areaPaths]}
          onOpenChange={(open) => {
            if (open) {
              void ensureAreasLoaded();
            }
          }}
          onChange={(value) => patch({ areaPaths: value ?? [] })}
        />
      </Field>
      <Field label="Type">
        <SearchSelect
          allowClear
          className="w-full"
          mode="multiple"
          options={WORK_ITEM_TYPE_OPTIONS.map((type) => ({ value: type, label: type }))}
          placeholder="Product backlog item, bug, or task"
          value={[...criteria.types]}
          onChange={(value) => patch({ types: value ?? [] })}
        />
      </Field>
      <Field label="State">
        <SearchSelect
          allowClear
          className="w-full"
          mode="multiple"
          options={WORK_ITEM_STATE_OPTIONS.map((state) => ({ value: state, label: state }))}
          placeholder="Any state"
          value={[...criteria.states]}
          onChange={(value) => patch({ states: value ?? [] })}
        />
      </Field>
      <Field label="Sprint">
        <SearchSelect
          allowClear
          className="w-full"
          mode="multiple"
          options={options.iterations.map((iteration) => ({
            value: iteration.path,
            label: sprintOptionLabel(iteration.name, iteration.path),
          }))}
          placeholder="One or more sprints"
          value={[...criteria.iterationPaths]}
          onChange={(value) => patch({ iterationPaths: value ?? [] })}
        />
      </Field>
      <Field label="Assigned to">
        <TeamMemberSelect
          roster={options.teamMembers}
          searchPeople={searchAzurePeople}
          value={[...criteria.assignees]}
          valueKey="displayName"
          onChange={(value) => patch({ assignees: value })}
        />
      </Field>
      <Field label="Tags">
        <Input
          allowClear
          className="w-full"
          placeholder="tag1, tag2"
          value={criteria.tags}
          onChange={(event) => patch({ tags: event.target.value })}
        />
      </Field>
      <Field label="Title contains">
        <Input
          allowClear
          className="w-full"
          placeholder="Words in the work item title"
          value={criteria.titleContains}
          onChange={(event) => patch({ titleContains: event.target.value })}
          onPressEnter={() => {
            if (ready) {
              onSubmit(criteria);
            }
          }}
        />
      </Field>
    </div>
  );

  const pullRequestFields = (
    <div className="grid gap-3">
      {workItemIdTags}
      <Field label="Date applies to">
        <Radio.Group
          className="w-full"
          options={[
            { label: "Opened", value: "opened" },
            { label: "Merged", value: "merged" },
          ]}
          value={criteria.dateField}
          onChange={(event) => patch({ dateField: event.target.value as PullRequestDateField })}
        />
      </Field>
      <Field label="Date range">
        <DatePicker.RangePicker
          className="w-full"
          value={rangeValue}
          onChange={(values) => {
            patch({
              dateFrom: values?.[0]?.format("YYYY-MM-DD") ?? null,
              dateTo: values?.[1]?.format("YYYY-MM-DD") ?? null,
            });
          }}
        />
      </Field>
      {criteria.dateField === "merged" ? (
        <Text type="secondary">
          Active pull requests have no merged date, so choosing Merged leaves them out. An
          optional date range narrows further by merge day.
        </Text>
      ) : null}
      <Field label="Authors">
        <TeamMemberSelect
          roster={options.teamMembers}
          searchPeople={searchAzurePeople}
          value={[...criteria.authorIds]}
          valueKey="id"
          onChange={(value) => patch({ authorIds: value })}
        />
      </Field>
      <Field label="Status">
        <SearchSelect
          allowClear
          className="w-full"
          mode="multiple"
          options={PULL_REQUEST_STATUS_OPTIONS.map((status) => ({ value: status, label: status }))}
          placeholder="Active or completed (default)"
          value={[...criteria.statuses]}
          onChange={(value) => patch({ statuses: value ?? [] })}
        />
      </Field>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Tabs
        className="min-h-0 flex-1 [&_.ant-tabs-content-holder]:min-h-0 [&_.ant-tabs-content-holder]:overflow-y-auto [&_.ant-tabs-content]:h-full"
        defaultActiveKey="pull-requests"
        items={[
          { key: "pull-requests", label: "Pull requests", children: pullRequestFields },
          { key: "work-items", label: "Work items", children: workItemFields },
        ]}
        size="small"
      />
      <div className="shrink-0 border-t border-slate-200 bg-white pt-3 dark:border-slate-700 dark:bg-transparent">
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!ready}
            icon={<SearchOutlined />}
            loading={loading}
            type="primary"
            onClick={() => onSubmit(criteria)}
          >
            Find pull requests
          </Button>
          <Button disabled={loading} onClick={clear}>
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}
