import ts from "typescript";

export type LiteralValue =
  | string
  | number
  | boolean
  | null
  | LiteralValue[]
  | { [key: string]: LiteralValue };

export function parseJs(fileName: string, text: string): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JSX,
  );
}

/** Top-level `const NAME = <initializer>` declarations, exported or not. */
export function topLevelConsts(
  source: ts.SourceFile,
): Map<string, ts.Expression> {
  const consts = new Map<string, ts.Expression>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) {
      continue;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) {
        consts.set(declaration.name.text, declaration.initializer);
      }
    }
  }
  return consts;
}

export function propertyName(name: ts.PropertyName): string | null {
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNumericLiteral(name)
  ) {
    return name.text;
  }
  if (ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  return null;
}

export function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** Object literal properties as `[name, initializer]`, skipping spreads and methods. */
export function objectEntries(
  node: ts.ObjectLiteralExpression,
): Array<[string, ts.Expression]> {
  const entries: Array<[string, ts.Expression]> = [];
  for (const property of node.properties) {
    if (ts.isPropertyAssignment(property)) {
      const name = propertyName(property.name);
      if (name != null) {
        entries.push([name, property.initializer]);
      }
    } else if (ts.isShorthandPropertyAssignment(property)) {
      entries.push([property.name.text, property.name]);
    }
  }
  return entries;
}

/**
 * Evaluates a plain literal (strings, numbers, booleans, null, arrays, objects).
 * Identifiers resolve through `consts`. Anything else (JSX, calls, arrows)
 * returns `undefined`.
 */
export function literalValue(
  expression: ts.Expression,
  consts: Map<string, ts.Expression> = new Map(),
  seen: Set<string> = new Set(),
): LiteralValue | undefined {
  const node = unwrap(expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isNumericLiteral(node)) {
    return Number(node.text);
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return -Number(node.operand.text);
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) {
    return true;
  }
  if (node.kind === ts.SyntaxKind.FalseKeyword) {
    return false;
  }
  if (node.kind === ts.SyntaxKind.NullKeyword) {
    return null;
  }
  if (ts.isArrayLiteralExpression(node)) {
    const items: LiteralValue[] = [];
    for (const element of node.elements) {
      if (ts.isSpreadElement(element)) {
        const spread = literalValue(element.expression, consts, seen);
        if (!Array.isArray(spread)) {
          return undefined;
        }
        items.push(...spread);
        continue;
      }
      const value = literalValue(element, consts, seen);
      if (value === undefined) {
        return undefined;
      }
      items.push(value);
    }
    return items;
  }
  if (ts.isObjectLiteralExpression(node)) {
    const result: { [key: string]: LiteralValue } = {};
    for (const [name, initializer] of objectEntries(node)) {
      const value = literalValue(initializer, consts, seen);
      if (value !== undefined) {
        result[name] = value;
      }
    }
    return result;
  }
  if (ts.isIdentifier(node)) {
    const target = consts.get(node.text);
    if (!target || seen.has(node.text)) {
      return undefined;
    }
    return literalValue(target, consts, new Set([...seen, node.text]));
  }
  return undefined;
}

/** Finds the first `const NAME = { ... }` anywhere in the file (including inside functions). */
export function findObjectConst(
  source: ts.SourceFile,
  name: string,
): ts.ObjectLiteralExpression | null {
  let found: ts.ObjectLiteralExpression | null = null;
  function visit(node: ts.Node): void {
    if (found) {
      return;
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer
    ) {
      const initializer = unwrap(node.initializer);
      if (ts.isObjectLiteralExpression(initializer)) {
        found = initializer;
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}
