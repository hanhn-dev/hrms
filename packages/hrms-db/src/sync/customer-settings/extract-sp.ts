export const HRMS_SP_DIR = "HRMS-DATABASE/HRMS/STOREPROCEDURE";

export type SpAssignment = { table: string; column: string; params: string[] };

export type SpSideEffect = {
  kind: "INSERT" | "UPDATE" | "DELETE" | "MERGE" | "EXEC";
  target: string;
  context: string | null;
  /** Parameters the guarding IF condition reads; empty when the write runs on every save. */
  params: string[];
  /** Settings columns a repeated UPDATE of a settings table rewrites (for example child rows). */
  columns: string[];
};

export type SpCatalog = {
  name: string;
  params: string[];
  assignments: SpAssignment[];
  sideEffects: SpSideEffect[];
};

export type ParamColumn =
  | { status: "resolved"; table: string; column: string }
  | {
      status: "ambiguous";
      candidates: Array<{ table: string; column: string }>;
    }
  | { status: "unmapped" };

const STOP_WORDS = new Set([
  "FROM",
  "WHERE",
  "SET",
  "SELECT",
  "IF",
  "ELSE",
  "BEGIN",
  "DECLARE",
  "UPDATE",
  "INSERT",
  "DELETE",
  "EXEC",
  "EXECUTE",
  "RETURN",
  "COMMIT",
  "ROLLBACK",
  "MERGE",
  "WHILE",
  "PRINT",
  "RAISERROR",
  "THROW",
  "GO",
  "OUTPUT",
  "OPTION",
]);

const ALIAS_KEYWORDS = new Set([
  "WITH",
  "ON",
  "WHERE",
  "INNER",
  "LEFT",
  "RIGHT",
  "FULL",
  "CROSS",
  "OUTER",
  "JOIN",
  "SET",
  "AS",
  "GROUP",
  "ORDER",
]);

/** Replaces comments with whitespace and empties string literals so keywords inside them never match. */
export function stripCommentsAndStrings(sql: string): string {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      while (i < sql.length && sql[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
      out += " ";
      continue;
    }
    if (ch === "'") {
      i += 1;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          break;
        }
        i += 1;
      }
      i += 1;
      out += "''";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function isWordStart(text: string, index: number): boolean {
  return (
    /[A-Za-z_]/.test(text[index] ?? "") &&
    !/[\w@#$]/.test(text[index - 1] ?? "")
  );
}

/** Index where a scalar expression starting at `start` ends (top-level comma, `;`, `)`, or statement keyword). */
export function readExpressionEnd(text: string, start: number): number {
  let depth = 0;
  let caseDepth = 0;
  let i = start;
  while (i < text.length) {
    const ch = text[i] ?? "";
    if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      if (depth === 0) {
        return i;
      }
      depth -= 1;
    } else if (depth === 0 && (ch === "," || ch === ";")) {
      return i;
    } else if (isWordStart(text, i)) {
      const word = /^[A-Za-z_]\w*/.exec(text.slice(i))?.[0] ?? ch;
      if (depth === 0) {
        const upper = word.toUpperCase();
        if (upper === "CASE") {
          caseDepth += 1;
        } else if (upper === "END") {
          if (caseDepth === 0) {
            return i;
          }
          caseDepth -= 1;
        } else if (caseDepth === 0 && STOP_WORDS.has(upper)) {
          return i;
        }
      }
      i += word.length;
      continue;
    }
    i += 1;
  }
  return text.length;
}

function variablesIn(expression: string): string[] {
  return [...expression.matchAll(/@(\w+)/g)].map((match) => match[1] ?? "");
}

function bareName(raw: string): string {
  const last = raw.split(".").pop() ?? raw;
  return last.replace(/^\[|\]$/g, "");
}

function precedingCondition(text: string, index: number): string | null {
  const window = text.slice(Math.max(0, index - 600), index);
  const matches = [...window.matchAll(/\bIF\b/gi)];
  const last = matches.at(-1);
  if (last?.index == null) {
    return null;
  }
  const tail = window.slice(last.index);
  const condition =
    tail
      .split(/\bBEGIN\b|\r?\n/i)[0]
      ?.replace(/\s+/g, " ")
      .trim() ?? "";
  return condition ? condition.slice(0, 160) : null;
}

/**
 * Parses one `USP_UPD_TCustomerSettings_*` script. `settingTables` are the
 * tables Backstage mirrors; writes to any other table, a second UPDATE of
 * the same settings table, and nested EXEC calls are reported as side effects.
 */
export function extractSpCatalog(
  sql: string,
  settingTables: readonly string[],
): SpCatalog {
  const clean = stripCommentsAndStrings(sql);
  const create =
    /\bCREATE\s+(?:OR\s+ALTER\s+)?PROC(?:EDURE)?\s+([\[\]\w.]+)/i.exec(clean);
  if (!create || create.index == null) {
    throw new Error("No CREATE PROCEDURE statement found.");
  }
  const name = bareName(create[1] ?? "");
  const afterName = create.index + create[0].length;
  const asMatch = /\bAS\b(?=\s*(?:BEGIN\b|SET\b|DECLARE\b|IF\b|\r?\n))/i.exec(
    clean.slice(afterName),
  );
  const headerEnd =
    asMatch?.index == null ? afterName : afterName + asMatch.index;
  const params = [...new Set(variablesIn(clean.slice(afterName, headerEnd)))];
  const paramSet = new Set(params.map((param) => param.toLowerCase()));
  const body = clean.slice(headerEnd);
  const canonicalTable = new Map(
    settingTables.map((table) => [table.toLowerCase(), table]),
  );

  const locals = new Map<string, Set<string>>();
  for (const match of body.matchAll(/@(\w+)\s*=(?!=)/g)) {
    const variable = (match[1] ?? "").toLowerCase();
    if (paramSet.has(variable) || match.index == null) {
      continue;
    }
    const start = match.index + match[0].length;
    const expression = body.slice(start, readExpressionEnd(body, start));
    const refs = locals.get(variable) ?? new Set<string>();
    for (const ref of variablesIn(expression)) {
      refs.add(ref);
    }
    locals.set(variable, refs);
  }

  function resolveParams(expression: string): string[] {
    const found = new Set<string>();
    const visit = (variable: string, seen: Set<string>): void => {
      const lower = variable.toLowerCase();
      if (paramSet.has(lower)) {
        found.add(
          params.find((param) => param.toLowerCase() === lower) ?? variable,
        );
        return;
      }
      if (seen.has(lower)) {
        return;
      }
      for (const ref of locals.get(lower) ?? []) {
        visit(ref, new Set([...seen, lower]));
      }
    };
    for (const variable of variablesIn(expression)) {
      visit(variable, new Set());
    }
    return [...found];
  }

  const assignments: SpAssignment[] = [];
  const sideEffects: SpSideEffect[] = [];
  const updatesPerTable = new Map<string, number>();
  const updatePattern =
    /\bUPDATE\s+((?:\[?\w+\]?\.)?\[?\w+\]?)(?:\s+WITH\s*\([^)]*\))?\s+SET\b/gi;
  for (const match of body.matchAll(updatePattern)) {
    if (match.index == null) {
      continue;
    }
    const target = bareName(match[1] ?? "");
    let i = match.index + match[0].length;
    const pending: Array<{ column: string; expression: string }> = [];
    const assignmentPattern = /\s*(?:\[?\w+\]?\.)?\[?(@?\w+)\]?\s*=(?!=)/y;
    for (;;) {
      assignmentPattern.lastIndex = i;
      const assignment = assignmentPattern.exec(body);
      if (!assignment) {
        break;
      }
      i = assignmentPattern.lastIndex;
      const end = readExpressionEnd(body, i);
      const column = assignment[1] ?? "";
      if (!column.startsWith("@")) {
        pending.push({ column, expression: body.slice(i, end) });
      }
      i = end;
      if (body[i] === ",") {
        i += 1;
        continue;
      }
      break;
    }

    let table = target;
    const tail = body.slice(i, i + 1500);
    const clauseEnd = tail.search(/\bWHERE\b|;|\bUPDATE\b|\bINSERT\b|\bEND\b/i);
    const fromClause = clauseEnd === -1 ? tail : tail.slice(0, clauseEnd);
    for (const alias of fromClause.matchAll(
      /\b(?:FROM|JOIN)\s+((?:\[?\w+\]?\.)?\[?\w+\]?)(?:\s+(?:AS\s+)?(\w+))?/gi,
    )) {
      const aliasName = alias[2];
      if (
        aliasName &&
        !ALIAS_KEYWORDS.has(aliasName.toUpperCase()) &&
        aliasName.toLowerCase() === target.toLowerCase()
      ) {
        table = bareName(alias[1] ?? target);
      }
    }

    const canonical = canonicalTable.get(table.toLowerCase());
    if (!canonical) {
      sideEffects.push(
        conditionalEffect(
          "UPDATE",
          table,
          precedingCondition(body, match.index),
        ),
      );
      continue;
    }
    const count = (updatesPerTable.get(canonical) ?? 0) + 1;
    updatesPerTable.set(canonical, count);
    if (count >= 2) {
      sideEffects.push({
        kind: "UPDATE",
        target: canonical,
        context: "more than one UPDATE of this table (for example child rows)",
        params: [],
        columns: pending.map((item) => item.column),
      });
    }
    for (const item of pending) {
      assignments.push({
        table: canonical,
        column: item.column,
        params: resolveParams(item.expression),
      });
    }
  }

  const writePatterns: Array<[SpSideEffect["kind"], RegExp]> = [
    ["INSERT", /\bINSERT\s+(?:INTO\s+)?((?:\[?\w+\]?\.)?\[?[@#]?\w+\]?)/gi],
    ["DELETE", /\bDELETE\s+(?:FROM\s+)?((?:\[?\w+\]?\.)?\[?[@#]?\w+\]?)/gi],
    ["MERGE", /\bMERGE\s+(?:INTO\s+)?((?:\[?\w+\]?\.)?\[?[@#]?\w+\]?)/gi],
    ["EXEC", /\bEXEC(?:UTE)?\s+((?:\[?\w+\]?\.)?\[?\w+\]?)/gi],
  ];
  for (const [kind, pattern] of writePatterns) {
    for (const match of body.matchAll(pattern)) {
      const target = bareName(match[1] ?? "");
      if (
        target.startsWith("@") ||
        target.startsWith("#") ||
        match.index == null
      ) {
        continue;
      }
      if (kind !== "EXEC" && canonicalTable.has(target.toLowerCase())) {
        continue;
      }
      sideEffects.push(
        conditionalEffect(kind, target, precedingCondition(body, match.index)),
      );
    }
  }

  function conditionalEffect(
    kind: SpSideEffect["kind"],
    target: string,
    context: string | null,
  ): SpSideEffect {
    return {
      kind,
      target,
      context,
      params: context ? resolveParams(context) : [],
      columns: [],
    };
  }

  return { name, params, assignments, sideEffects };
}

/** Which settings column a procedure parameter ends up in. */
export function resolveParamColumn(sp: SpCatalog, param: string): ParamColumn {
  const lower = param.toLowerCase();
  const candidates = sp.assignments.filter((assignment) =>
    assignment.params.some((item) => item.toLowerCase() === lower),
  );
  const unique = [
    ...new Map(
      candidates.map((item) => [
        `${item.table}.${item.column}`.toLowerCase(),
        item,
      ]),
    ).values(),
  ];
  if (unique.length === 0) {
    return { status: "unmapped" };
  }
  const exact = unique.filter((item) => item.column.toLowerCase() === lower);
  const pick =
    exact.length === 1
      ? exact
      : unique.length === 1
        ? unique
        : unique.filter((item) => item.params.length === 1);
  if (pick.length === 1 && pick[0]) {
    return { status: "resolved", table: pick[0].table, column: pick[0].column };
  }
  return {
    status: "ambiguous",
    candidates: unique.map((item) => ({
      table: item.table,
      column: item.column,
    })),
  };
}
