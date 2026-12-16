import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Card, Divider, Typography, message } from "antd";
import {
  DEFAULT_SETTINGS,
  MESSAGE,
  type AutofillSettings,
  type AutofillResponse,
  type FillReport,
  type ScannedField,
  type NetworkCaptureResponse,
  type StepResult,
  type TestCase,
  type TestCaseProgressMessage,
  type TestCaseReport,
} from "@/shared/messaging";
import {
  bindPageShortcuts,
  resolvePopupShortcutAction,
} from "@/features/shortcuts";
import { ActionBar } from "./ActionBar";
import { FieldList } from "./FieldList";
import { TypeSettings } from "./TypeSettings";
import { ProfileSettings } from "./ProfileSettings";
import { FillReportPanel } from "./FillReportPanel";
import { HostAllowlist } from "./HostAllowlist";
import {
  NetworkTimingPanel,
  type NetworkTimingRow,
} from "@/features/network-timing";
import { TestCasesPanel } from "@/features/step-runner";
import { formatFillOutcome } from "@/shared/page-toast";

async function sendMessage<T>(payload: unknown): Promise<T> {
  return (await chrome.runtime.sendMessage(payload)) as T;
}

export function PopupPanel() {
  const [fields, setFields] = useState<ScannedField[]>([]);
  const [url, setUrl] = useState("");
  const [rootSelector, setRootSelector] = useState<string | undefined>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<AutofillSettings>(DEFAULT_SETTINGS);
  const [fillReport, setFillReport] = useState<FillReport | null>(null);
  const [customHosts, setCustomHosts] = useState<string[]>([]);
  const [networkRows, setNetworkRows] = useState<NetworkTimingRow[]>([]);
  const [networkCapturing, setNetworkCapturing] = useState(false);
  const [networkBusy, setNetworkBusy] = useState(false);
  const [showAllNetworkTypes, setShowAllNetworkTypes] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [picking, setPicking] = useState(false);
  const [filling, setFilling] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [selectedTestCaseId, setSelectedTestCaseId] = useState<string | null>(
    null,
  );
  const [testRunning, setTestRunning] = useState(false);
  const [testLiveResults, setTestLiveResults] = useState<StepResult[]>([]);
  const [lastTestReport, setLastTestReport] = useState<TestCaseReport | null>(
    null,
  );

  const refreshFromStorage = useCallback(async () => {
    try {
      const scanResult = await sendMessage<
        AutofillResponse & {
          fields?: ScannedField[];
          url?: string;
          rootSelector?: string;
        }
      >({ type: MESSAGE.GET_LAST_SCAN });
      if (scanResult.ok && "fields" in scanResult) {
        setFields(scanResult.fields ?? []);
        setUrl(scanResult.url ?? "");
        setRootSelector(scanResult.rootSelector);
      }
      const settingsResult = await sendMessage<{
        ok: true;
        settings: AutofillSettings;
      }>({ type: MESSAGE.GET_SETTINGS });
      if (settingsResult.ok) {
        setSettings(settingsResult.settings);
      }
      const reportResult = await sendMessage<{
        ok: true;
        report: FillReport | null;
      }>({ type: MESSAGE.GET_LAST_FILL_REPORT });
      if (reportResult.ok) {
        setFillReport(reportResult.report);
      }
      const hostsResult = await sendMessage<{
        ok: true;
        hosts: string[];
      }>({ type: MESSAGE.GET_CUSTOM_HOSTS });
      if (hostsResult.ok) {
        setCustomHosts(hostsResult.hosts ?? []);
      }
      const casesResult = await sendMessage<{
        ok: true;
        cases: TestCase[];
      }>({ type: MESSAGE.GET_TEST_CASES });
      if (casesResult.ok) {
        setTestCases(casesResult.cases ?? []);
        setSelectedTestCaseId((current) => {
          if (current && casesResult.cases.some((c) => c.id === current)) {
            return current;
          }
          return casesResult.cases[0]?.id ?? null;
        });
      }
      const testReportResult = await sendMessage<{
        ok: true;
        report: TestCaseReport | null;
      }>({ type: MESSAGE.GET_LAST_TEST_REPORT });
      if (testReportResult.ok) {
        setLastTestReport(testReportResult.report);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refreshFromStorage();
  }, [refreshFromStorage]);

  useEffect(() => {
    const onMessage = (message: TestCaseProgressMessage) => {
      if (message?.type !== MESSAGE.TEST_CASE_PROGRESS) {
        return;
      }
      setTestLiveResults((prev) => {
        const next = [...prev];
        const existing = next.findIndex(
          (entry) => entry.stepId === message.result.stepId,
        );
        if (existing >= 0) {
          next[existing] = message.result;
        } else {
          next.push(message.result);
        }
        return next;
      });
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const pullNetworkCapture = async () => {
      try {
        const result = await sendMessage<
          NetworkCaptureResponse | { ok: false; error: string }
        >({ type: MESSAGE.GET_NETWORK_CAPTURE });
        if (cancelled || !result.ok) {
          return;
        }
        setNetworkRows(result.rows);
        setNetworkCapturing(result.capturing);
      } catch (e) {
        console.error(e);
      }
    };

    void pullNetworkCapture();
    const timer = window.setInterval(() => {
      void pullNetworkCapture();
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const applyNetworkCapture = (result: NetworkCaptureResponse) => {
    setNetworkRows(result.rows);
    setNetworkCapturing(result.capturing);
  };

  const handleStartNetworkCapture = async () => {
    setNetworkBusy(true);
    setError(null);
    try {
      const result = await sendMessage<
        NetworkCaptureResponse | { ok: false; error: string }
      >({ type: MESSAGE.START_NETWORK_CAPTURE });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      applyNetworkCapture(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setNetworkBusy(false);
    }
  };

  const handleStopNetworkCapture = async () => {
    setNetworkBusy(true);
    setError(null);
    try {
      const result = await sendMessage<
        NetworkCaptureResponse | { ok: false; error: string }
      >({ type: MESSAGE.STOP_NETWORK_CAPTURE });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      applyNetworkCapture(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setNetworkBusy(false);
    }
  };

  const applyFillResponse = (response: AutofillResponse) => {
    if (!response.ok || !("filledCount" in response)) {
      return;
    }
    const report: FillReport = {
      filledCount: response.filledCount,
      skippedCount: response.skippedCount,
      failedCount: response.failedCount ?? 0,
      entries: response.entries ?? [],
      personaId: settings.activePersonaId,
      scenarioId: settings.activeScenarioId,
      at: Date.now(),
      url,
    };
    setFillReport(report);
    message.success(formatFillOutcome(report));
  };

  const handleTestCasesChange = async (cases: TestCase[]) => {
    setTestCases(cases);
    setError(null);
    try {
      const result = await sendMessage<{
        ok: true;
        cases: TestCase[];
      }>({ type: MESSAGE.SET_TEST_CASES, cases });
      if (result.ok) {
        setTestCases(result.cases);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRunTestCase = async (testCase: TestCase) => {
    setTestRunning(true);
    setTestLiveResults([]);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.RUN_TEST_CASE,
        testCase,
        personaId: settings.activePersonaId,
        scenarioId: settings.activeScenarioId,
        typingDelayMs: settings.typingDelayMs,
        startWithInvalid: settings.startWithInvalid,
        overwriteExistingValues: settings.overwriteExistingValues,
        rootSelector,
        useMarkedRoot: true,
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      if ("report" in response && response.report) {
        setLastTestReport(response.report);
        setTestLiveResults(response.report.results);
        if (response.report.cancelled) {
          message.info(`Cancelled: ${response.report.name}`);
        } else if (response.report.passed) {
          message.success(`Passed: ${response.report.name}`);
        } else {
          const failed = response.report.results.find(
            (entry) => entry.status === "failed",
          );
          message.error(failed?.message ?? `Failed: ${response.report.name}`);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setTestRunning(false);
    }
  };

  const handleStopTestCase = async () => {
    try {
      await sendMessage<AutofillResponse>({ type: MESSAGE.CANCEL_TEST_CASE });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleScanPage = async () => {
    setScanning(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.SCAN,
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      if ("fields" in response) {
        setFields(response.fields);
        setUrl(response.url);
        setRootSelector(response.rootSelector);
        setSelectedIds([]);
        message.success(`Scanned ${response.fields.length} field(s)`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setScanning(false);
    }
  };

  const handlePickScan = async () => {
    setPicking(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.START_PICK_SCAN,
      });
      if (!response.ok) {
        setError(response.error);
        setPicking(false);
        return;
      }
      if (!("started" in response) || response.started !== true) {
        setError(
          "Pick mode did not start on any frame. Refresh the page and try again.",
        );
        setPicking(false);
        return;
      }
      message.info("Click a form section on the page…");
      window.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPicking(false);
    }
  };

  const handlePickFill = async () => {
    setPicking(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.START_PICK_FILL,
        personaId: settings.activePersonaId,
        scenarioId: settings.activeScenarioId,
        overwriteExistingValues: settings.overwriteExistingValues,
      });
      if (!response.ok) {
        setError(response.error);
        setPicking(false);
        return;
      }
      if (!("started" in response) || response.started !== true) {
        setError(
          "Pick mode did not start on any frame. Refresh the page and try again.",
        );
        setPicking(false);
        return;
      }
      message.info("Click a form section to fill…");
      window.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPicking(false);
    }
  };

  const handlePickAutoType = async () => {
    setPicking(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.START_PICK_AUTO_TYPE,
        typingDelayMs: settings.typingDelayMs,
        startWithInvalid: settings.startWithInvalid,
        personaId: settings.activePersonaId,
        overwriteExistingValues: settings.overwriteExistingValues,
      });
      if (!response.ok) {
        setError(response.error);
        setPicking(false);
        return;
      }
      if (!("started" in response) || response.started !== true) {
        setError(
          "Pick mode did not start on any frame. Refresh the page and try again.",
        );
        setPicking(false);
        return;
      }
      message.info("Click a form section to auto-type…");
      window.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPicking(false);
    }
  };

  const handleFillSelected = async () => {
    setFilling(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.FILL,
        fieldIds: selectedIds,
        useMarkedRoot: true,
        rootSelector,
        personaId: settings.activePersonaId,
        scenarioId: settings.activeScenarioId,
        overwriteExistingValues: settings.overwriteExistingValues,
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      applyFillResponse(response);
      await refreshFromStorage();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setFilling(false);
    }
  };

  const handleAutoType = async () => {
    if (selectedIds.length === 0) {
      message.warning("Select a field to auto-type");
      return;
    }
    setTyping(true);
    setError(null);
    try {
      const response = await sendMessage<AutofillResponse>({
        type: MESSAGE.AUTO_TYPE,
        fieldIds: selectedIds,
        useMarkedRoot: true,
        rootSelector,
        typingDelayMs: settings.typingDelayMs,
        startWithInvalid: settings.startWithInvalid,
        personaId: settings.activePersonaId,
        overwriteExistingValues: settings.overwriteExistingValues,
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      if ("typedCount" in response) {
        if (response.cancelled) {
          message.info(
            `Typing cancelled (typed ${response.typedCount} field(s))`,
          );
        } else if (response.typedCount === 0) {
          message.warning(
            `No fields typed (skipped ${response.skippedCount}${response.failedCount ? `, failed ${response.failedCount}` : ""})`,
          );
        } else if (response.typedCount === 1 && response.label) {
          message.success(`Auto-typed into ${response.label}`);
        } else {
          const failPart =
            response.failedCount > 0 ? `, failed ${response.failedCount}` : "";
          const skipPart =
            response.skippedCount > 0
              ? `, skipped ${response.skippedCount}`
              : "";
          message.success(
            `Auto-typed ${response.typedCount} field(s)${skipPart}${failPart}`,
          );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setTyping(false);
    }
  };

  const handleCancelAutoType = async () => {
    await sendMessage<AutofillResponse>({ type: MESSAGE.CANCEL_AUTO_TYPE });
  };

  const handleSettingsChange = async (patch: Partial<AutofillSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await sendMessage({ type: MESSAGE.SET_SETTINGS, settings: patch });
  };

  const handleCustomHostsChange = async (hosts: string[]) => {
    const result = await sendMessage<{
      ok: boolean;
      hosts?: string[];
      error?: string;
    }>({ type: MESSAGE.SET_CUSTOM_HOSTS, hosts });
    if (!result.ok) {
      throw new Error(result.error || "Could not update hosts");
    }
    setCustomHosts(result.hosts ?? hosts);
  };

  const shortcutActionsRef = useRef({
    busy: false,
    hasSelection: false,
    pickScan: handlePickScan,
    scanPage: handleScanPage,
    pickFill: handlePickFill,
    fillSelected: handleFillSelected,
    pickAutoType: handlePickAutoType,
    autoType: handleAutoType,
  });
  shortcutActionsRef.current = {
    busy: scanning || picking || filling || typing,
    hasSelection: selectedIds.length > 0,
    pickScan: handlePickScan,
    scanPage: handleScanPage,
    pickFill: handlePickFill,
    fillSelected: handleFillSelected,
    pickAutoType: handlePickAutoType,
    autoType: handleAutoType,
  };

  useEffect(() => {
    return bindPageShortcuts({
      document,
      onAction: (actionId) => {
        const actions = shortcutActionsRef.current;
        if (actions.busy) {
          return;
        }
        const popupAction = resolvePopupShortcutAction(
          actionId,
          actions.hasSelection,
        );
        switch (popupAction) {
          case "pick-scan":
            void actions.pickScan();
            break;
          case "scan-page":
            void actions.scanPage();
            break;
          case "pick-fill":
            void actions.pickFill();
            break;
          case "fill-selected":
            void actions.fillSelected();
            break;
          case "pick-auto-type":
            void actions.pickAutoType();
            break;
          case "auto-type":
            void actions.autoType();
            break;
          default:
            break;
        }
      },
    });
    // Bind once; shortcutActionsRef always has the latest handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only
  }, []);

  return (
    <Card
      size="small"
      className="autofill:w-[760px] autofill:border-0 autofill:shadow-none"
      title={
        <div>
          <Typography.Title level={5} className="autofill:!mb-0">
            Form Autofill
          </Typography.Title>
          {url ? (
            <Typography.Text
              type="secondary"
              ellipsis
              className="autofill:text-xs"
            >
              {url}
            </Typography.Text>
          ) : null}
        </div>
      }
    >
      {error ? (
        <Alert
          type="error"
          message={error}
          showIcon
          className="autofill:mb-3"
          closable
          onClose={() => setError(null)}
        />
      ) : null}

      <Typography.Paragraph type="secondary" className="autofill:!mb-2 autofill:text-xs">
        Use <strong>Pick &amp; scan</strong> or <strong>Pick &amp; fill</strong>{" "}
        like DevTools inspector: click the form section (or any field inside it)
        to capture or fill that area. <strong>Pick &amp; type</strong> highlights
        a single field — click it to keystroke-type. Shortcuts:{" "}
        <strong>Alt+Shift+P</strong> / <strong>S</strong> / <strong>F</strong> /{" "}
        <strong>T</strong>.
      </Typography.Paragraph>

      <ActionBar
        scanning={scanning}
        picking={picking}
        filling={filling}
        typing={typing}
        hasSelection={selectedIds.length > 0}
        onScanPage={() => void handleScanPage()}
        onPickScan={() => void handlePickScan()}
        onPickFill={() => void handlePickFill()}
        onFillSelected={() => void handleFillSelected()}
        onPickAutoType={() => void handlePickAutoType()}
        onAutoTypeSelected={() => void handleAutoType()}
        onCancelAutoType={() => void handleCancelAutoType()}
      />

      <Divider className="autofill:!my-3" />

      <Typography.Text strong className="autofill:mb-2 autofill:block">
        Request timing
      </Typography.Text>
      <NetworkTimingPanel
        capturing={networkCapturing}
        busy={networkBusy}
        rows={networkRows}
        showAllTypes={showAllNetworkTypes}
        onStart={() => void handleStartNetworkCapture()}
        onStop={() => void handleStopNetworkCapture()}
        onShowAllTypesChange={setShowAllNetworkTypes}
      />

      <Divider className="autofill:!my-3" />

      <Typography.Text strong className="autofill:mb-2 autofill:block">
        Test cases
      </Typography.Text>
      <TestCasesPanel
        cases={testCases}
        running={testRunning}
        selectedId={selectedTestCaseId}
        lastReport={lastTestReport}
        liveResults={testLiveResults}
        onSelect={setSelectedTestCaseId}
        onChangeCases={(cases) => void handleTestCasesChange(cases)}
        onRun={(testCase) => void handleRunTestCase(testCase)}
        onStop={() => void handleStopTestCase()}
      />

      <Divider className="autofill:!my-3" />

      <ProfileSettings
        settings={settings}
        onChange={(p) => void handleSettingsChange(p)}
      />

      <Divider className="autofill:!my-3" />

      <TypeSettings
        settings={settings}
        onChange={(p) => void handleSettingsChange(p)}
      />

      <Divider className="autofill:!my-3" />

      <Typography.Text strong className="autofill:mb-2 autofill:block">
        Last fill report
      </Typography.Text>
      <FillReportPanel report={fillReport} />

      <Divider className="autofill:!my-3" />

      <HostAllowlist
        hosts={customHosts}
        onChange={handleCustomHostsChange}
      />

      <Divider className="autofill:!my-3" />

      <Typography.Text strong className="autofill:mb-2 autofill:block">
        Captured fields ({fields.length})
        {rootSelector ? (
          <Typography.Text type="secondary" className="autofill:ml-1 autofill:font-normal">
            · scoped
          </Typography.Text>
        ) : null}
      </Typography.Text>
      <FieldList
        fields={fields}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />
    </Card>
  );
}

export {
  ActionBar,
  FieldList,
  TypeSettings,
  ProfileSettings,
  FillReportPanel,
  HostAllowlist,
};
