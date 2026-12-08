import type {
  CustomerSettingCategory,
  CustomerSettingField,
  CustomerSettingSelectOption,
  CustomerSettingValueType,
} from "../../employer/settings/catalog.ts";
import type { HrmsApiCatalog } from "./extract-api.ts";
import {
  resolveParamColumn,
  type ParamColumn,
  type SpCatalog,
} from "./extract-sp.ts";
import type { HrmsUiCatalog, HrmsUiSetting } from "./extract-ui.ts";

export type HrmsCustomerSettingSources = {
  ui: HrmsUiCatalog;
  api: HrmsApiCatalog;
  /** Parsed save procedures keyed by procedure name (case-insensitive lookup). */
  procedures: Record<string, SpCatalog>;
};

export type BackstageCustomerSettingCatalog = {
  categories: readonly CustomerSettingCategory[];
  fields: readonly CustomerSettingField[];
  notMirrored: readonly { key: string }[];
  notMirroredTabs: readonly { id: string }[];
  backstageOnly: readonly { key: string }[];
};

export type ProposedSettingField = Omit<CustomerSettingField, "table"> & {
  table: string;
};

export type MissingSetting = {
  key: string;
  tab: string;
  group: string | null;
  after: string | null;
  procedure: string | null;
  param: string | null;
  column: ParamColumn | null;
  proposed: ProposedSettingField | null;
  snippet: string | null;
  flags: string[];
};

export type SettingChange = {
  key: string;
  attribute: string;
  backstage: unknown;
  hrms: unknown;
};

export type StaleEntry = {
  key: string;
  list: "catalog" | "notMirrored" | "backstageOnly";
  detail: string;
};

export type NewTab = {
  id: string;
  label: string;
  procedure: string | null;
  keys: string[];
};

export type ProcedureSideEffects = {
  procedure: string;
  effects: string[];
  mirroredKeys: string[];
};

export type CustomerSettingsDriftReport = {
  target: "customer-settings";
  missing: MissingSetting[];
  changed: SettingChange[];
  stale: StaleEntry[];
  newTabs: NewTab[];
  unresolved: Array<{ key: string; tab: string; detail: string }>;
  sideEffects: ProcedureSideEffects[];
  acknowledged: {
    notMirrored: number;
    notMirroredTabs: number;
    backstageOnly: number;
  };
};

const COMPLEX_TYPES = new Set([
  "custom",
  "employeeTags",
  "retirementReminder",
  "submissionPeriod",
  "multiSelection",
]);

const BACKSTAGE_TABLE_CONST: Record<string, string> = {
  TCustomerSettings: "CS",
  TTNEEmployerConfiguration: "TNE",
  TExternal_Payroll_Configuration: "PAY",
};

export function normalizeText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** Text compared without case, spacing, or quote marks, so HRMS typos like "HR , L1" are not drift. */
export function sameWording(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const comparable = (value: string | null | undefined) =>
    (value ?? "").toLowerCase().replace(/[\s'"`‘’“”]+/g, "");
  return comparable(left) === comparable(right);
}

type MappedType =
  | {
      kind: "simple";
      type: CustomerSettingValueType;
      options?: CustomerSettingSelectOption[];
      trueLabel?: string;
      falseLabel?: string;
    }
  | { kind: "complex"; type: string }
  | { kind: "ignored" }
  | { kind: "unknown" };

function selectOptions(setting: HrmsUiSetting): CustomerSettingSelectOption[] {
  return (setting.options ?? [])
    .filter((option) => typeof option.value !== "boolean")
    .map((option) => ({
      label: normalizeText(option.label),
      value: option.value as string | number,
    }));
}

/** Maps an HRMS `SETTING_MAPPINGS` entry onto a Backstage value type. */
export function mapHrmsType(setting: HrmsUiSetting | undefined): MappedType {
  if (!setting?.type) {
    return { kind: "unknown" };
  }
  const { type } = setting;
  if (type === "headingText") {
    return { kind: "ignored" };
  }
  if (type === "checkbox" || type === "checkboxWithCopy") {
    const options = setting.options ?? [];
    if (
      options.length > 0 &&
      options.some((option) => typeof option.value !== "boolean")
    ) {
      return {
        kind: "simple",
        type: "select",
        options: selectOptions(setting),
      };
    }
    const trueOption = options.find((option) => option.value === true)?.label;
    const falseOption = options.find((option) => option.value === false)?.label;
    const trueLabel =
      setting.yesText ??
      (trueOption && trueOption !== "Yes" ? trueOption : undefined);
    const falseLabel =
      setting.noText ??
      (falseOption && falseOption !== "No" ? falseOption : undefined);
    return {
      kind: "simple",
      type: "bool",
      ...(trueLabel ? { trueLabel } : {}),
      ...(falseLabel ? { falseLabel } : {}),
    };
  }
  if (type === "radio" || type === "selection") {
    const options = selectOptions(setting);
    // Options HRMS loads at runtime are unknown here, so Backstage keeps a free-text field.
    return options.length > 0
      ? { kind: "simple", type: "select", options }
      : { kind: "simple", type: "text" };
  }
  if (type === "number" || type === "numberWithUnit") {
    return { kind: "simple", type: "number" };
  }
  if (type === "text" || type === "textArea") {
    return { kind: "simple", type: "text" };
  }
  if (type === "jsonData" || type === "travelFieldConfig") {
    return { kind: "simple", type: "json" };
  }
  return { kind: "complex", type };
}

type HrmsEntry = {
  key: string;
  tab: string;
  group: string | null;
  inUi: boolean;
  setting: HrmsUiSetting | undefined;
  api: {
    tab: string;
    procedure: string | null;
    param: string;
    transforms: string[];
    overridden: boolean;
    customLogic: boolean;
  } | null;
};

function collectEntries(sources: HrmsCustomerSettingSources): HrmsEntry[] {
  const apiRefs = new Map<string, NonNullable<HrmsEntry["api"]>[]>();
  for (const tab of sources.api.tabs) {
    for (const param of tab.params) {
      for (const key of param.uiKeys) {
        const refs = apiRefs.get(key) ?? [];
        refs.push({
          tab: tab.id,
          procedure: tab.procedure,
          param: param.param,
          transforms: param.transforms,
          overridden: tab.overriddenParams.includes(param.param),
          customLogic: tab.hasCustomLogic,
        });
        apiRefs.set(key, refs);
      }
    }
  }
  const pickRef = (key: string, tab: string): HrmsEntry["api"] => {
    const refs = apiRefs.get(key) ?? [];
    return refs.find((ref) => ref.tab === tab) ?? refs[0] ?? null;
  };

  const entries: HrmsEntry[] = [];
  const seen = new Set<string>();
  for (const tab of sources.ui.tabs) {
    for (const key of tab.keys) {
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const group = tab.groups.find((item) => item.keys.includes(key));
      entries.push({
        key,
        tab: tab.id,
        group: group ? normalizeText(group.label) : null,
        inUi: true,
        setting: sources.ui.settings[key],
        api: pickRef(key, tab.id),
      });
    }
  }
  for (const [key, refs] of apiRefs) {
    if (seen.has(key) || !refs[0]) {
      continue;
    }
    seen.add(key);
    entries.push({
      key,
      tab: refs[0].tab,
      group: null,
      inUi: false,
      setting: sources.ui.settings[key],
      api: refs[0],
    });
  }
  return entries;
}

function procedureFor(
  sources: HrmsCustomerSettingSources,
  name: string | null,
): SpCatalog | null {
  if (!name) {
    return null;
  }
  const lower = name.toLowerCase();
  const match = Object.entries(sources.procedures).find(
    ([key]) => key.toLowerCase() === lower,
  );
  return match?.[1] ?? null;
}

function effectLabel(effect: SpCatalog["sideEffects"][number]): string {
  return `${effect.kind} ${effect.target}${effect.context ? ` (${effect.context})` : ""}`;
}

/**
 * "blocking" when the write is tied to this key (its IF reads the parameter,
 * it rewrites the column, or the procedure saves only this one parameter);
 * "procedure" when it runs on every save regardless of which key changed;
 * null when it is tied to other keys.
 */
function sideEffectRelation(
  procedure: SpCatalog,
  effect: SpCatalog["sideEffects"][number],
  param: string | null,
  column: string | null,
): "blocking" | "procedure" | null {
  const lowerParam = param?.toLowerCase();
  const lowerColumn = column?.toLowerCase();
  if (
    lowerParam &&
    effect.params.some((item) => item.toLowerCase() === lowerParam)
  ) {
    return "blocking";
  }
  if (
    lowerColumn &&
    effect.columns.some((item) => item.toLowerCase() === lowerColumn)
  ) {
    return "blocking";
  }
  if (effect.params.length > 0 || effect.columns.length > 0) {
    return null;
  }
  const savedParams = new Set(
    procedure.assignments.flatMap((assignment) =>
      assignment.params.map((item) => item.toLowerCase()),
    ),
  );
  return savedParams.size <= 1 ? "blocking" : "procedure";
}

function isIgnorable(entry: HrmsEntry): boolean {
  if (entry.setting?.type === "headingText") {
    return true;
  }
  return (
    !entry.api &&
    (entry.setting?.skipRender === true || entry.setting?.readOnly === true)
  );
}

function buildProposed(
  entry: HrmsEntry,
  mapped: MappedType,
  column: ParamColumn | null,
): ProposedSettingField | null {
  if (mapped.kind !== "simple" || column?.status !== "resolved") {
    return null;
  }
  const setting = entry.setting;
  const proposed: ProposedSettingField = {
    key: entry.key,
    label: normalizeText(setting?.label) || entry.key,
    table: column.table,
    column: column.column,
    type: mapped.type,
  };
  const description = normalizeText(setting?.description);
  if (description) {
    proposed.description = description;
  }
  if (mapped.options?.length) {
    proposed.options = mapped.options;
  }
  if (mapped.trueLabel) {
    proposed.trueLabel = mapped.trueLabel;
  }
  if (mapped.falseLabel) {
    proposed.falseLabel = mapped.falseLabel;
  }
  if (setting?.min !== undefined) {
    proposed.min = setting.min;
  }
  if (setting?.max !== undefined) {
    proposed.max = setting.max;
  }
  if (setting?.enabledWhen) {
    proposed.enabledWhen = setting.enabledWhen;
  }
  return proposed;
}

/** TypeScript source for `catalog.ts`, written with the same helpers the catalog uses. */
export function proposedFieldSnippet(field: ProposedSettingField): string {
  const tableConst =
    BACKSTAGE_TABLE_CONST[field.table] ?? JSON.stringify(field.table);
  const extra: string[] = [];
  const isTneBool =
    field.type === "bool" && field.table === "TTNEEmployerConfiguration";
  if (!isTneBool) {
    if (field.table !== "TCustomerSettings") {
      extra.push(`table: ${tableConst}`);
    }
    if (field.column !== field.key) {
      extra.push(`column: ${JSON.stringify(field.column)}`);
    }
  }
  if (field.description) {
    extra.push(`description: ${JSON.stringify(field.description)}`);
  }
  if (field.min !== undefined) {
    extra.push(`min: ${field.min}`);
  }
  if (field.max !== undefined) {
    extra.push(`max: ${field.max}`);
  }
  if (field.trueLabel) {
    extra.push(`trueLabel: ${JSON.stringify(field.trueLabel)}`);
  }
  if (field.falseLabel) {
    extra.push(`falseLabel: ${JSON.stringify(field.falseLabel)}`);
  }
  if (field.enabledWhen) {
    extra.push(
      `enabledWhen: { key: ${JSON.stringify(field.enabledWhen.key)}, value: ${JSON.stringify(field.enabledWhen.value)} }`,
    );
  }
  const extraArg = extra.length ? `, { ${extra.join(", ")} }` : "";
  const key = JSON.stringify(field.key);
  const label = JSON.stringify(field.label);
  if (isTneBool) {
    return `tneBool(${key}, ${JSON.stringify(field.column)}, ${label}${extraArg}),`;
  }
  if (field.type === "select") {
    const options = (field.options ?? [])
      .map(
        (option) =>
          `{ label: ${JSON.stringify(option.label)}, value: ${JSON.stringify(option.value)} }`,
      )
      .join(", ");
    return `selectField(${key}, ${label}, [${options}]${extraArg}),`;
  }
  const helpers: Record<CustomerSettingValueType, string> = {
    bool: "boolField",
    text: "textField",
    number: "numberField",
    select: "selectField",
    json: "jsonField",
  };
  const helper = helpers[field.type];
  return `${helper}(${key}, ${label}${extraArg}),`;
}

function compareField(
  field: CustomerSettingField,
  entry: HrmsEntry,
  mapped: MappedType,
  column: ParamColumn | null,
  categoryOf: Map<string, CustomerSettingCategory>,
): SettingChange[] {
  const changes: SettingChange[] = [];
  const push = (attribute: string, backstage: unknown, hrms: unknown): void => {
    changes.push({ key: field.key, attribute, backstage, hrms });
  };
  const category = categoryOf.get(field.key);
  if (category && category.id !== entry.tab) {
    push("category", category.id, entry.tab);
  }
  if (category?.groups?.length && entry.group) {
    const group = category.groups.find((item) => item.keys.includes(field.key));
    if (normalizeText(group?.label) !== entry.group) {
      push("group", group?.label ?? null, entry.group);
    }
  }
  if (
    column?.status === "resolved" &&
    (field.table !== column.table ||
      field.column.toLowerCase() !== column.column.toLowerCase())
  ) {
    push(
      "column",
      `${field.table}.${field.column}`,
      `${column.table}.${column.column}`,
    );
  }
  const setting = entry.setting;
  if (!setting) {
    return changes;
  }
  const hrmsLabel = normalizeText(setting.label);
  if (hrmsLabel && !sameWording(field.label, hrmsLabel)) {
    push("label", field.label, hrmsLabel);
  }
  const hrmsDescription = normalizeText(setting.description);
  if (hrmsDescription && !sameWording(field.description, hrmsDescription)) {
    push("description", field.description ?? null, hrmsDescription);
  }
  if (mapped.kind !== "simple") {
    return changes;
  }
  if (mapped.type !== field.type) {
    push("type", field.type, mapped.type);
    return changes;
  }
  if (field.type === "select") {
    const left = JSON.stringify(
      (field.options ?? []).map((option) => [
        normalizeText(option.label),
        String(option.value),
      ]),
    );
    const right = JSON.stringify(
      (mapped.options ?? []).map((option) => [
        option.label,
        String(option.value),
      ]),
    );
    if (left !== right) {
      push("options", field.options ?? [], mapped.options ?? []);
    }
  }
  if (field.type === "bool") {
    if ((mapped.trueLabel ?? null) !== (field.trueLabel ?? null)) {
      push("trueLabel", field.trueLabel ?? null, mapped.trueLabel ?? null);
    }
    if ((mapped.falseLabel ?? null) !== (field.falseLabel ?? null)) {
      push("falseLabel", field.falseLabel ?? null, mapped.falseLabel ?? null);
    }
  }
  if (setting.min !== undefined && setting.min !== field.min) {
    push("min", field.min ?? null, setting.min);
  }
  if (setting.max !== undefined && setting.max !== field.max) {
    push("max", field.max ?? null, setting.max);
  }
  if (
    JSON.stringify(setting.enabledWhen ?? null) !==
    JSON.stringify(field.enabledWhen ?? null)
  ) {
    push("enabledWhen", field.enabledWhen ?? null, setting.enabledWhen ?? null);
  }
  return changes;
}

/** Compares the Backstage customer-settings catalog with what HRMS defines today. */
export function diffCustomerSettings(
  sources: HrmsCustomerSettingSources,
  backstage: BackstageCustomerSettingCatalog,
): CustomerSettingsDriftReport {
  const entries = collectEntries(sources);
  const fieldByKey = new Map(
    backstage.fields.map((field) => [field.key, field]),
  );
  const categoryOf = new Map<string, CustomerSettingCategory>();
  for (const category of backstage.categories) {
    for (const key of category.keys) {
      if (!categoryOf.has(key)) {
        categoryOf.set(key, category);
      }
    }
  }
  const categoryIds = new Set(
    backstage.categories.map((category) => category.id as string),
  );
  const notMirrored = new Set(backstage.notMirrored.map((item) => item.key));
  const notMirroredTabs = new Set(
    backstage.notMirroredTabs.map((item) => item.id),
  );
  const backstageOnly = new Set(
    backstage.backstageOnly.map((item) => item.key),
  );

  const report: CustomerSettingsDriftReport = {
    target: "customer-settings",
    missing: [],
    changed: [],
    stale: [],
    newTabs: [],
    unresolved: [],
    sideEffects: [],
    acknowledged: { notMirrored: 0, notMirroredTabs: 0, backstageOnly: 0 },
  };

  const tabOrder: Array<{
    id: string;
    label: string;
    procedure: string | null;
  }> = [];
  for (const tab of sources.ui.tabs) {
    tabOrder.push({
      id: tab.id,
      label: tab.label,
      procedure:
        sources.api.tabs.find((item) => item.id === tab.id)?.procedure ?? null,
    });
  }
  for (const tab of sources.api.tabs) {
    if (!tabOrder.some((item) => item.id === tab.id)) {
      tabOrder.push({ id: tab.id, label: tab.id, procedure: tab.procedure });
    }
  }
  for (const tab of tabOrder) {
    if (notMirroredTabs.has(tab.id)) {
      report.acknowledged.notMirroredTabs += 1;
      continue;
    }
    if (!categoryIds.has(tab.id)) {
      report.newTabs.push({
        ...tab,
        keys: entries
          .filter((entry) => entry.tab === tab.id)
          .map((entry) => entry.key),
      });
    }
  }

  const hrmsKeys = new Set(entries.map((entry) => entry.key));
  const previousInTab = new Map<string, string | null>();
  const mirroredByProcedure = new Map<string, string[]>();

  for (const entry of entries) {
    const previous = previousInTab.get(entry.tab) ?? null;
    if (fieldByKey.has(entry.key)) {
      previousInTab.set(entry.tab, entry.key);
    }
    if (isIgnorable(entry) || notMirroredTabs.has(entry.tab)) {
      continue;
    }
    const mapped = mapHrmsType(entry.setting);
    if (mapped.kind === "ignored") {
      continue;
    }
    const tabProcedure =
      sources.api.tabs.find((tab) => tab.id === entry.tab)?.procedure ?? null;
    const procedure = procedureFor(
      sources,
      entry.api?.procedure ?? tabProcedure,
    );
    let column =
      entry.api && procedure
        ? resolveParamColumn(procedure, entry.api.param)
        : null;
    let sameNamedParam = false;
    if (!entry.api && procedure) {
      const fallback = resolveParamColumn(procedure, entry.key);
      if (fallback.status === "resolved") {
        column = fallback;
        sameNamedParam = true;
      }
    }
    const field = fieldByKey.get(entry.key);

    if (field) {
      report.changed.push(
        ...compareField(field, entry, mapped, column, categoryOf),
      );
      if (column && column.status !== "resolved") {
        report.unresolved.push({
          key: entry.key,
          tab: entry.tab,
          detail: `parameter @${entry.api?.param} is ${column.status}`,
        });
      }
      if (procedure) {
        const keys = mirroredByProcedure.get(procedure.name) ?? [];
        keys.push(entry.key);
        mirroredByProcedure.set(procedure.name, keys);
      }
      continue;
    }
    if (notMirrored.has(entry.key)) {
      report.acknowledged.notMirrored += 1;
      continue;
    }

    const flags: string[] = [];
    if (!entry.inUi) {
      flags.push("apiOnly");
    }
    if (!entry.api) {
      flags.push("noApiParam");
      if (sameNamedParam) {
        flags.push(`columnFromProcedureParam:${procedure?.name}`);
      }
    } else {
      for (const transform of entry.api.transforms) {
        flags.push(`apiTransform:${transform}`);
      }
      if (entry.api.overridden) {
        flags.push("apiOverride");
      }
      if (entry.api.customLogic) {
        flags.push(`apiLogic:${entry.api.tab}`);
      }
    }
    if (mapped.kind === "complex") {
      flags.push(`complexType:${mapped.type}`);
    } else if (mapped.kind === "unknown") {
      flags.push("noUiMetadata");
    }
    if (entry.setting?.component) {
      flags.push(`component:${entry.setting.component}`);
    }
    const param = entry.api?.param ?? (sameNamedParam ? entry.key : null);
    const resolvedColumn = column?.status === "resolved" ? column.column : null;
    for (const effect of procedure?.sideEffects ?? []) {
      const relation = sideEffectRelation(
        procedure!,
        effect,
        param,
        resolvedColumn,
      );
      if (relation === "blocking") {
        flags.push(`sideEffect:${effectLabel(effect)}`);
      } else if (relation === "procedure") {
        flags.push(`procedureSideEffect:${effectLabel(effect)}`);
      }
    }
    if (entry.api && !procedure) {
      flags.push(`procedureNotFound:${entry.api.procedure ?? "none"}`);
    }
    if (column && column.status !== "resolved") {
      flags.push(`column:${column.status}`);
      report.unresolved.push({
        key: entry.key,
        tab: entry.tab,
        detail: `parameter @${entry.api?.param} is ${column.status}`,
      });
    }
    const proposed = buildProposed(entry, mapped, column);
    report.missing.push({
      key: entry.key,
      tab: entry.tab,
      group: entry.group,
      after: previous,
      procedure: entry.api?.procedure ?? null,
      param: entry.api?.param ?? null,
      column,
      proposed,
      snippet: proposed ? proposedFieldSnippet(proposed) : null,
      flags,
    });
  }

  for (const field of backstage.fields) {
    if (hrmsKeys.has(field.key)) {
      if (backstageOnly.has(field.key)) {
        report.stale.push({
          key: field.key,
          list: "backstageOnly",
          detail:
            "HRMS now defines this setting; drop the Backstage-only entry.",
        });
      }
      continue;
    }
    if (backstageOnly.has(field.key)) {
      report.acknowledged.backstageOnly += 1;
      continue;
    }
    report.stale.push({
      key: field.key,
      list: "catalog",
      detail: "Not in the HRMS UI constants or the save handler.",
    });
  }
  for (const key of notMirrored) {
    if (!hrmsKeys.has(key)) {
      report.stale.push({
        key,
        list: "notMirrored",
        detail: "No longer defined by HRMS; drop the not-mirrored entry.",
      });
    }
  }
  for (const id of notMirroredTabs) {
    if (!tabOrder.some((tab) => tab.id === id)) {
      report.stale.push({
        key: id,
        list: "notMirrored",
        detail:
          "Tab no longer defined by HRMS; drop the not-mirrored tab entry.",
      });
    }
  }

  for (const [name, keys] of mirroredByProcedure) {
    const procedure = procedureFor(sources, name);
    if (procedure?.sideEffects.length) {
      report.sideEffects.push({
        procedure: name,
        effects: procedure.sideEffects.map(effectLabel),
        mirroredKeys: keys,
      });
    }
  }
  return report;
}

/** True when the report has something the catalog has not accounted for. */
export function hasUnexplainedDrift(
  report: CustomerSettingsDriftReport,
): boolean {
  return (
    report.missing.length > 0 ||
    report.changed.length > 0 ||
    report.stale.length > 0 ||
    report.newTabs.length > 0
  );
}
