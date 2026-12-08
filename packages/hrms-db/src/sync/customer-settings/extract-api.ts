import ts from "typescript";
import { findObjectConst, objectEntries, parseJs, unwrap } from "../js-ast.ts";

export const HRMS_API_HANDLER_PATH =
  "HRMS.CoreAPI/HRMS.Core.WebAPI.Node/Features/Employer/Settings/Handlers/UpdateSetupCustomerSetting.js";

const SETTINGS_OBJECT = "customerSettingObject";

export type HrmsApiParam = {
  param: string;
  uiKeys: string[];
  transforms: string[];
};

export type HrmsApiTab = {
  id: string;
  procedure: string | null;
  params: HrmsApiParam[];
  overriddenParams: string[];
  hasCustomLogic: boolean;
};

export type HrmsApiCatalog = { tabs: HrmsApiTab[] };

function settingsKeysIn(expression: ts.Node): string[] {
  const keys: string[] = [];
  function visit(node: ts.Node): void {
    if (
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === SETTINGS_OBJECT
    ) {
      keys.push(node.name.text);
    } else if (
      ts.isElementAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === SETTINGS_OBJECT &&
      ts.isStringLiteral(node.argumentExpression)
    ) {
      keys.push(node.argumentExpression.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(expression);
  return [...new Set(keys)];
}

function callNamesIn(expression: ts.Node): string[] {
  const names: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      names.push(node.expression.getText());
    }
    ts.forEachChild(node, visit);
  }
  visit(expression);
  return [...new Set(names)];
}

function stringEntries(
  node: ts.ObjectLiteralExpression | null,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!node) {
    return map;
  }
  for (const [name, initializer] of objectEntries(node)) {
    const value = unwrap(initializer);
    if (
      ts.isStringLiteral(value) ||
      ts.isNoSubstitutionTemplateLiteral(value)
    ) {
      map.set(name, value.text);
    }
  }
  return map;
}

/** Reads `PROCEDURE_BY_TAB` and the per-tab parameter `object` from the HRMS save handler. */
export function extractApiCatalog(
  text: string,
  fileName = "UpdateSetupCustomerSetting.js",
): HrmsApiCatalog {
  const source = parseJs(fileName, text);
  const procedures = stringEntries(findObjectConst(source, "PROCEDURE_BY_TAB"));
  const objectNode = findObjectConst(source, "object");
  if (!objectNode) {
    throw new Error(`${fileName} has no per-tab \`object\` literal.`);
  }

  const overrides = new Map<string, Set<string>>();
  const customLogicTabs = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (
        operator === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        ts.isPropertyAccessExpression(node.left.expression) &&
        ts.isIdentifier(node.left.expression.expression) &&
        node.left.expression.expression.text === "object"
      ) {
        const tab = node.left.expression.name.text;
        const params = overrides.get(tab) ?? new Set<string>();
        params.add(node.left.name.text);
        overrides.set(tab, params);
      }
      if (
        (operator === ts.SyntaxKind.EqualsEqualsEqualsToken ||
          operator === ts.SyntaxKind.EqualsEqualsToken) &&
        ts.isIdentifier(node.left) &&
        node.left.text === "tab" &&
        ts.isStringLiteral(node.right)
      ) {
        customLogicTabs.add(node.right.text);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);

  const tabs: HrmsApiTab[] = [];
  const seen = new Set<string>();
  for (const [id, initializer] of objectEntries(objectNode)) {
    const tabNode = unwrap(initializer);
    if (!ts.isObjectLiteralExpression(tabNode)) {
      continue;
    }
    seen.add(id);
    tabs.push({
      id,
      procedure: procedures.get(id) ?? null,
      params: objectEntries(tabNode).map(([param, value]) => ({
        param,
        uiKeys: settingsKeysIn(value),
        transforms: callNamesIn(value),
      })),
      overriddenParams: [...(overrides.get(id) ?? [])],
      hasCustomLogic: customLogicTabs.has(id),
    });
  }
  for (const [id, procedure] of procedures) {
    if (!seen.has(id)) {
      tabs.push({
        id,
        procedure,
        params: [],
        overriddenParams: [],
        hasCustomLogic: customLogicTabs.has(id),
      });
    }
  }
  return { tabs };
}
