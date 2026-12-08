import path from "node:path";
import {
  CUSTOMER_SETTING_CATEGORIES,
  CUSTOMER_SETTING_FIELDS,
  CUSTOMER_SETTING_TABLES,
  CUSTOMER_SETTING_TABS_NOT_MIRRORED,
  CUSTOMER_SETTINGS_BACKSTAGE_ONLY,
  CUSTOMER_SETTINGS_NOT_MIRRORED,
} from "../../employer/settings/catalog.ts";
import {
  findSqlFile,
  readSourceFile,
  readTextFile,
  type HrmsSourceRoots,
} from "../sources.ts";
import {
  diffCustomerSettings,
  type CustomerSettingsDriftReport,
  type HrmsCustomerSettingSources,
} from "./diff.ts";
import { extractApiCatalog, HRMS_API_HANDLER_PATH } from "./extract-api.ts";
import { extractSpCatalog, HRMS_SP_DIR, type SpCatalog } from "./extract-sp.ts";
import { extractUiCatalog, HRMS_UI_CONSTANTS_PATH } from "./extract-ui.ts";

export type LoadedCustomerSettingSources = HrmsCustomerSettingSources & {
  files: string[];
  missingProcedures: string[];
};

export function loadCustomerSettingSources(
  roots: HrmsSourceRoots,
): LoadedCustomerSettingSources {
  const uiFile = readSourceFile(roots.sourceRoot, HRMS_UI_CONSTANTS_PATH);
  const apiFile = readSourceFile(roots.sourceRoot, HRMS_API_HANDLER_PATH);
  const ui = extractUiCatalog(uiFile.text, uiFile.path);
  const api = extractApiCatalog(apiFile.text, apiFile.path);
  const files = [uiFile.path, apiFile.path];
  const procedures: Record<string, SpCatalog> = {};
  const missingProcedures: string[] = [];
  const spDir = path.join(roots.dbRoot, HRMS_SP_DIR);
  for (const name of new Set(
    api.tabs
      .map((tab) => tab.procedure)
      .filter((item): item is string => !!item),
  )) {
    const file = findSqlFile(spDir, name);
    if (!file) {
      missingProcedures.push(name);
      continue;
    }
    procedures[name] = extractSpCatalog(
      readTextFile(file),
      CUSTOMER_SETTING_TABLES,
    );
    files.push(file);
  }
  return { ui, api, procedures, files, missingProcedures };
}

export function runCustomerSettingsDrift(roots: HrmsSourceRoots): {
  report: CustomerSettingsDriftReport;
  files: string[];
  missingProcedures: string[];
} {
  const sources = loadCustomerSettingSources(roots);
  const report = diffCustomerSettings(sources, {
    categories: CUSTOMER_SETTING_CATEGORIES,
    fields: CUSTOMER_SETTING_FIELDS,
    notMirrored: CUSTOMER_SETTINGS_NOT_MIRRORED,
    notMirroredTabs: CUSTOMER_SETTING_TABS_NOT_MIRRORED,
    backstageOnly: CUSTOMER_SETTINGS_BACKSTAGE_ONLY,
  });
  return {
    report,
    files: sources.files,
    missingProcedures: sources.missingProcedures,
  };
}

function cell(value: unknown): string {
  const text =
    value == null
      ? "—"
      : typeof value === "string"
        ? value
        : JSON.stringify(value);
  const flat = text.replace(/\s+/g, " ").replace(/\|/g, "\\|");
  return flat.length > 140 ? `${flat.slice(0, 140)}…` : flat || "—";
}

export function renderCustomerSettingsMarkdown(
  report: CustomerSettingsDriftReport,
  missingProcedures: readonly string[] = [],
): string {
  const lines: string[] = ["# Customer settings drift", ""];
  lines.push(
    `Missing ${report.missing.length} · Changed ${report.changed.length} · Stale ${report.stale.length} · New tabs ${report.newTabs.length} · Unresolved ${report.unresolved.length}`,
    `Acknowledged: ${report.acknowledged.notMirrored} not mirrored, ${report.acknowledged.notMirroredTabs} tabs not mirrored, ${report.acknowledged.backstageOnly} Backstage-only`,
    "",
  );
  if (missingProcedures.length) {
    lines.push(
      `Procedure scripts not found: ${missingProcedures.join(", ")}`,
      "",
    );
  }
  if (report.newTabs.length) {
    lines.push(
      "## New tabs",
      "",
      "| Tab | Label | Procedure | Keys |",
      "|---|---|---|---|",
    );
    for (const tab of report.newTabs) {
      lines.push(
        `| ${tab.id} | ${cell(tab.label)} | ${cell(tab.procedure)} | ${cell(tab.keys.join(", "))} |`,
      );
    }
    lines.push("");
  }
  if (report.missing.length) {
    lines.push(
      "## Missing in Backstage",
      "",
      "| Key | Tab | Group | After | Column | Flags |",
      "|---|---|---|---|---|---|",
    );
    for (const item of report.missing) {
      const column =
        item.column?.status === "resolved"
          ? `${item.column.table}.${item.column.column}`
          : (item.column?.status ?? "no param");
      lines.push(
        `| ${item.key} | ${item.tab} | ${cell(item.group)} | ${cell(item.after)} | ${column} | ${cell(item.flags.join(", "))} |`,
      );
    }
    lines.push("");
  }
  if (report.changed.length) {
    lines.push(
      "## Changed",
      "",
      "| Key | Attribute | Backstage | HRMS |",
      "|---|---|---|---|",
    );
    for (const change of report.changed) {
      lines.push(
        `| ${change.key} | ${change.attribute} | ${cell(change.backstage)} | ${cell(change.hrms)} |`,
      );
    }
    lines.push("");
  }
  if (report.stale.length) {
    lines.push("## Stale", "", "| Key | List | Detail |", "|---|---|---|");
    for (const item of report.stale) {
      lines.push(`| ${item.key} | ${item.list} | ${cell(item.detail)} |`);
    }
    lines.push("");
  }
  if (report.unresolved.length) {
    lines.push("## Unresolved", "");
    for (const item of report.unresolved) {
      lines.push(`- ${item.key} (${item.tab}): ${item.detail}`);
    }
    lines.push("");
  }
  if (report.sideEffects.length) {
    lines.push(
      "## Save side effects Backstage skips for mirrored settings",
      "",
    );
    for (const item of report.sideEffects) {
      lines.push(`- ${item.procedure}: ${item.effects.join("; ")}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
