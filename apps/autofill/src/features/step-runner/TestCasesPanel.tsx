import { useMemo, useState, type CSSProperties } from "react";
import {
  Button,
  Input,
  List,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  CopyOutlined,
  PlusOutlined,
  PlayCircleOutlined,
  StopOutlined,
} from "@ant-design/icons";
import type {
  AssertKind,
  StepAction,
  StepResult,
  TestCase,
  TestCaseReport,
  TestStep,
} from "./schema";
import {
  ASSERT_KINDS,
  STEP_ACTIONS,
  createEmptyStep,
  createEmptyTestCase,
  createStepId,
} from "./schema";

export interface TestCasesPanelProps {
  cases: TestCase[];
  running: boolean;
  selectedId: string | null;
  lastReport: TestCaseReport | null;
  liveResults: StepResult[];
  onSelect: (id: string | null) => void;
  onChangeCases: (cases: TestCase[]) => void;
  onRun: (testCase: TestCase) => void;
  onStop: () => void;
}

const panelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
};

const stepRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "110px 1fr 1fr 90px auto",
  gap: 6,
  alignItems: "center",
  marginBottom: 6,
};

function statusColor(
  status: StepResult["status"],
): "success" | "error" | "default" | "warning" {
  switch (status) {
    case "passed":
      return "success";
    case "failed":
      return "error";
    case "cancelled":
      return "warning";
    default:
      return "default";
  }
}

function updateCase(
  cases: TestCase[],
  id: string,
  patch: Partial<TestCase> | ((current: TestCase) => TestCase),
): TestCase[] {
  return cases.map((entry) => {
    if (entry.id !== id) {
      return entry;
    }
    const next =
      typeof patch === "function"
        ? patch(entry)
        : { ...entry, ...patch, updatedAt: Date.now() };
    return { ...next, updatedAt: Date.now() };
  });
}

export function TestCasesPanel({
  cases,
  running,
  selectedId,
  lastReport,
  liveResults,
  onSelect,
  onChangeCases,
  onRun,
  onStop,
}: TestCasesPanelProps): React.JSX.Element {
  const [nameDraft, setNameDraft] = useState("");
  const selected = useMemo(
    () => cases.find((entry) => entry.id === selectedId) ?? null,
    [cases, selectedId],
  );

  const resultByStepId = useMemo(() => {
    const map = new Map<string, StepResult>();
    for (const result of liveResults) {
      map.set(result.stepId, result);
    }
    if (liveResults.length === 0 && lastReport?.testCaseId === selectedId) {
      for (const result of lastReport.results) {
        map.set(result.stepId, result);
      }
    }
    return map;
  }, [liveResults, lastReport, selectedId]);

  const handleCreate = () => {
    const next = createEmptyTestCase(`Test case ${cases.length + 1}`);
    onChangeCases([...cases, next]);
    onSelect(next.id);
    setNameDraft(next.name);
  };

  const handleDuplicate = () => {
    if (!selected) {
      return;
    }
    const copy: TestCase = {
      ...selected,
      id: createEmptyTestCase().id,
      name: `${selected.name} (copy)`,
      steps: selected.steps.map((step) => ({
        ...step,
        id: createStepId(),
      })),
      updatedAt: Date.now(),
    };
    onChangeCases([...cases, copy]);
    onSelect(copy.id);
    setNameDraft(copy.name);
  };

  const handleDelete = () => {
    if (!selected) {
      return;
    }
    const next = cases.filter((entry) => entry.id !== selected.id);
    onChangeCases(next);
    onSelect(next[0]?.id ?? null);
    setNameDraft(next[0]?.name ?? "");
  };

  const patchSelected = (mutator: (current: TestCase) => TestCase) => {
    if (!selected) {
      return;
    }
    onChangeCases(updateCase(cases, selected.id, mutator));
  };

  const updateStep = (stepId: string, patch: Partial<TestStep>) => {
    patchSelected((current) => ({
      ...current,
      steps: current.steps.map((step) =>
        step.id === stepId ? { ...step, ...patch } : step,
      ),
    }));
  };

  const moveStep = (stepId: string, direction: -1 | 1) => {
    patchSelected((current) => {
      const index = current.steps.findIndex((step) => step.id === stepId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.steps.length) {
        return current;
      }
      const steps = [...current.steps];
      const [item] = steps.splice(index, 1);
      steps.splice(nextIndex, 0, item!);
      return { ...current, steps };
    });
  };

  return (
    <div style={panelStyle}>
      <Space wrap>
        <Button
          size="small"
          icon={<PlusOutlined />}
          onClick={handleCreate}
          disabled={running}
        >
          New
        </Button>
        <Button
          size="small"
          icon={<CopyOutlined />}
          onClick={handleDuplicate}
          disabled={!selected || running}
        >
          Duplicate
        </Button>
        <Button
          size="small"
          danger
          icon={<DeleteOutlined />}
          onClick={handleDelete}
          disabled={!selected || running}
        >
          Delete
        </Button>
        {running ? (
          <Button
            size="small"
            danger
            icon={<StopOutlined />}
            onClick={onStop}
          >
            Stop
          </Button>
        ) : (
          <Button
            size="small"
            type="primary"
            icon={<PlayCircleOutlined />}
            disabled={!selected || selected.steps.length === 0}
            onClick={() => selected && onRun(selected)}
          >
            Run on active tab
          </Button>
        )}
      </Space>

      {cases.length === 0 ? (
        <Typography.Text type="secondary" className="autofill:text-xs">
          No test cases yet. Create one, add steps (fill, click, wait, assert),
          then run on the active HRMS tab.
        </Typography.Text>
      ) : (
        <List
          size="small"
          bordered
          dataSource={cases}
          style={{ maxHeight: 140, overflow: "auto" }}
          renderItem={(item) => (
            <List.Item
              style={{
                cursor: "pointer",
                background:
                  item.id === selectedId ? "rgba(22, 119, 255, 0.08)" : undefined,
              }}
              onClick={() => {
                onSelect(item.id);
                setNameDraft(item.name);
              }}
            >
              <Typography.Text ellipsis style={{ maxWidth: 280 }}>
                {item.name}
              </Typography.Text>
              <Typography.Text type="secondary" className="autofill:text-xs">
                {item.steps.length} step{item.steps.length === 1 ? "" : "s"}
              </Typography.Text>
            </List.Item>
          )}
        />
      )}

      {selected ? (
        <>
          <Input
            size="small"
            value={nameDraft || selected.name}
            disabled={running}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={() => {
              const name = nameDraft.trim() || selected.name;
              setNameDraft(name);
              patchSelected((current) => ({ ...current, name }));
            }}
            placeholder="Test case name"
          />

          <Typography.Text strong className="autofill:text-xs">
            Steps
          </Typography.Text>

          {selected.steps.map((step, index) => {
            const result = resultByStepId.get(step.id);
            return (
              <div key={step.id}>
                <div style={stepRowStyle}>
                  <Select
                    size="small"
                    value={step.action}
                    disabled={running}
                    options={STEP_ACTIONS.map((action) => ({
                      value: action,
                      label: action,
                    }))}
                    onChange={(action: StepAction) =>
                      updateStep(step.id, {
                        action,
                        assertKind:
                          action === "assert"
                            ? step.assertKind ?? "textContains"
                            : undefined,
                      })
                    }
                  />
                  <Input
                    size="small"
                    placeholder="Target (selector or text)"
                    value={step.target ?? ""}
                    disabled={running || step.action === "fill" || step.action === "type"}
                    onChange={(event) =>
                      updateStep(step.id, { target: event.target.value })
                    }
                  />
                  {step.action === "assert" ? (
                    <Space.Compact style={{ width: "100%" }}>
                      <Select
                        size="small"
                        style={{ width: 120 }}
                        value={step.assertKind ?? "textContains"}
                        disabled={running}
                        options={ASSERT_KINDS.map((kind) => ({
                          value: kind,
                          label: kind,
                        }))}
                        onChange={(assertKind: AssertKind) =>
                          updateStep(step.id, { assertKind })
                        }
                      />
                      <Input
                        size="small"
                        placeholder="Expected"
                        value={step.value ?? ""}
                        disabled={
                          running || (step.assertKind ?? "textContains") === "visible"
                        }
                        onChange={(event) =>
                          updateStep(step.id, { value: event.target.value })
                        }
                      />
                    </Space.Compact>
                  ) : (
                    <Input
                      size="small"
                      placeholder={
                        step.action === "wait"
                          ? "Duration ms (optional)"
                          : "Value / note"
                      }
                      value={step.value ?? ""}
                      disabled={
                        running ||
                        step.action === "fill" ||
                        step.action === "click"
                      }
                      onChange={(event) =>
                        updateStep(step.id, { value: event.target.value })
                      }
                    />
                  )}
                  <Typography.Text
                    type="secondary"
                    className="autofill:text-xs"
                  >
                    #{index + 1}
                  </Typography.Text>
                  <Space size={2}>
                    <Button
                      size="small"
                      icon={<ArrowUpOutlined />}
                      disabled={running || index === 0}
                      onClick={() => moveStep(step.id, -1)}
                    />
                    <Button
                      size="small"
                      icon={<ArrowDownOutlined />}
                      disabled={
                        running || index === selected.steps.length - 1
                      }
                      onClick={() => moveStep(step.id, 1)}
                    />
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      disabled={running || selected.steps.length <= 1}
                      onClick={() =>
                        patchSelected((current) => ({
                          ...current,
                          steps: current.steps.filter((s) => s.id !== step.id),
                        }))
                      }
                    />
                  </Space>
                </div>
                {result ? (
                  <Tag
                    color={statusColor(result.status)}
                    className="autofill:mb-2"
                  >
                    {result.status}
                    {result.message ? ` — ${result.message}` : ""}
                  </Tag>
                ) : null}
              </div>
            );
          })}

          <Button
            size="small"
            icon={<PlusOutlined />}
            disabled={running}
            onClick={() =>
              patchSelected((current) => ({
                ...current,
                steps: [...current.steps, createEmptyStep("click")],
              }))
            }
          >
            Add step
          </Button>
        </>
      ) : null}

      {lastReport && lastReport.testCaseId === selectedId ? (
        <Typography.Text
          type={lastReport.passed ? "success" : "danger"}
          className="autofill:text-xs"
        >
          Last run: {lastReport.passed ? "passed" : "failed"}
          {lastReport.cancelled ? " (cancelled)" : ""} ·{" "}
          {lastReport.results.filter((r) => r.status === "passed").length}/
          {lastReport.results.length} steps
        </Typography.Text>
      ) : null}
    </div>
  );
}
