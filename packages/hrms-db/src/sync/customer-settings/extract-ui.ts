import ts from "typescript";
import {
  findObjectConst,
  literalValue,
  objectEntries,
  parseJs,
  topLevelConsts,
  unwrap,
  type LiteralValue,
} from "../js-ast.ts";

export const HRMS_UI_CONSTANTS_PATH =
  "HRMS.Web/HRMS.Web/HRM/DashBoard_React/Areas/CustomerSetting/Components/CustomerSettingCategories/_constants.js";

export type HrmsUiOption = { label: string; value: string | number | boolean };

export type HrmsUiSetting = {
  key: string;
  label: string | null;
  description: string | null;
  type: string | null;
  options?: HrmsUiOption[];
  enabledWhen?: { key: string; value: LiteralValue };
  min?: number;
  max?: number;
  yesText?: string;
  noText?: string;
  unitKey?: string;
  skipRender: boolean;
  readOnly: boolean;
  component?: string;
};

export type HrmsUiGroup = { id: string; label: string; keys: string[] };

export type HrmsUiTab = {
  id: string;
  label: string;
  keys: string[];
  groups: HrmsUiGroup[];
  customComponent?: string;
};

export type HrmsUiCatalog = {
  tabs: HrmsUiTab[];
  settings: Record<string, HrmsUiSetting>;
};

function asString(value: LiteralValue | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: LiteralValue | undefined): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function asStringList(value: LiteralValue | undefined): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function asOptions(
  value: LiteralValue | undefined,
): HrmsUiOption[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const options: HrmsUiOption[] = [];
  for (const item of value) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const optionValue = item.value;
      if (
        typeof optionValue === "string" ||
        typeof optionValue === "number" ||
        typeof optionValue === "boolean"
      ) {
        options.push({
          label: String(item.label ?? optionValue),
          value: optionValue,
        });
      }
    }
  }
  return options;
}

function componentTag(tagName: ts.JsxTagNameExpression): string | undefined {
  const name = tagName.getText();
  return /^[A-Z]/.test(name) ? name : undefined;
}

function jsxComponentName(expression: ts.Expression): string | undefined {
  const node = unwrap(expression);
  if (ts.isJsxSelfClosingElement(node)) {
    return componentTag(node.tagName);
  }
  if (ts.isJsxElement(node)) {
    return componentTag(node.openingElement.tagName);
  }
  if (ts.isJsxFragment(node)) {
    for (const child of node.children) {
      if (ts.isJsxSelfClosingElement(child) || ts.isJsxElement(child)) {
        const name = jsxComponentName(child as unknown as ts.Expression);
        if (name) {
          return name;
        }
      }
    }
  }
  return undefined;
}

function readSetting(
  key: string,
  node: ts.ObjectLiteralExpression,
  consts: Map<string, ts.Expression>,
): HrmsUiSetting {
  const props = new Map(objectEntries(node));
  const read = (name: string): LiteralValue | undefined => {
    const initializer = props.get(name);
    return initializer ? literalValue(initializer, consts) : undefined;
  };
  const setting: HrmsUiSetting = {
    key,
    label: asString(read("label")),
    description: asString(read("description")),
    type: asString(read("type")),
    skipRender: read("skipRender") === true,
    readOnly: read("readOnly") === true,
  };
  const options = asOptions(read("options"));
  if (options) {
    setting.options = options;
  }
  const enabledWhen = read("enabledWhen");
  if (
    enabledWhen &&
    typeof enabledWhen === "object" &&
    !Array.isArray(enabledWhen) &&
    typeof enabledWhen.key === "string"
  ) {
    setting.enabledWhen = {
      key: enabledWhen.key,
      value: enabledWhen.value ?? null,
    };
  }
  const min = asNumber(read("minValue"));
  if (min !== undefined) {
    setting.min = min;
  }
  const max = asNumber(read("maxValue"));
  if (max !== undefined) {
    setting.max = max;
  }
  const yesText = asString(read("yesText"));
  if (yesText) {
    setting.yesText = yesText;
  }
  const noText = asString(read("noText"));
  if (noText) {
    setting.noText = noText;
  }
  const unitKey = asString(read("unitKey"));
  if (unitKey) {
    setting.unitKey = unitKey;
  }
  const component = props.get("component");
  if (component) {
    const name = jsxComponentName(component);
    if (name) {
      setting.component = name;
    }
  }
  return setting;
}

/** Reads `SETTING_KEYS` (tabs) and `SETTING_MAPPINGS` (field metadata) from HRMS `_constants.js`. */
export function extractUiCatalog(
  text: string,
  fileName = "_constants.js",
): HrmsUiCatalog {
  const source = parseJs(fileName, text);
  const consts = topLevelConsts(source);
  const keysNode = findObjectConst(source, "SETTING_KEYS");
  const mappingsNode = findObjectConst(source, "SETTING_MAPPINGS");
  if (!keysNode || !mappingsNode) {
    throw new Error(
      `${fileName} has no SETTING_KEYS or SETTING_MAPPINGS object.`,
    );
  }

  const tabs: HrmsUiTab[] = [];
  for (const [id, initializer] of objectEntries(keysNode)) {
    const value = literalValue(initializer, consts);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue;
    }
    const groups: HrmsUiGroup[] = [];
    const rawGroups = value.groups;
    if (
      rawGroups &&
      typeof rawGroups === "object" &&
      !Array.isArray(rawGroups)
    ) {
      for (const [groupId, group] of Object.entries(rawGroups)) {
        if (group && typeof group === "object" && !Array.isArray(group)) {
          groups.push({
            id: groupId,
            label: asString(group.label) ?? groupId,
            keys: asStringList(group.keys),
          });
        }
      }
    }
    const tab: HrmsUiTab = {
      id,
      label: asString(value.label) ?? id,
      keys: asStringList(value.keys),
      groups,
    };
    const customComponent = asString(value.customComponent);
    if (customComponent) {
      tab.customComponent = customComponent;
    }
    tabs.push(tab);
  }

  const settings: Record<string, HrmsUiSetting> = {};
  for (const [key, initializer] of objectEntries(mappingsNode)) {
    const node = unwrap(initializer);
    if (ts.isObjectLiteralExpression(node)) {
      settings[key] = readSetting(key, node, consts);
    }
  }
  return { tabs, settings };
}
