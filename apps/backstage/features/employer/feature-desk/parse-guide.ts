const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const PROCEDURE_PREFIX =
  /^(?:SP_|USP_|Usp_|usp_|OV_|FN_|Fn_|UFN_|Ufn_|TFN_|Proc_)/i;

const SKIP_NAMES = new Set([
  "dbo",
  "tables",
  "storeprocedure",
  "hrms",
  "select",
  "from",
  "where",
  "and",
  "null",
]);

export type GuideProcedure = {
  name: string;
  database: string | null;
};

export type ParsedFeatureGuide = {
  overview: string;
  knownGaps: string[];
  tables: string[];
  procedures: GuideProcedure[];
};

export function isSimpleIdentifier(value: string): boolean {
  return IDENT.test(value) && value.length <= 128;
}

export function isProcedureName(name: string): boolean {
  if (!isSimpleIdentifier(name)) {
    return false;
  }
  return PROCEDURE_PREFIX.test(name) || /^(?:SP|USP)[A-Za-z0-9_]+$/.test(name);
}

export function isTableName(name: string): boolean {
  if (!isSimpleIdentifier(name) || isProcedureName(name)) {
    return false;
  }
  if (SKIP_NAMES.has(name.toLowerCase())) {
    return false;
  }
  return (
    /^T[A-Z][A-Za-z0-9_]*$/.test(name) ||
    /^t[A-Z][A-Za-z0-9_]*$/.test(name) ||
    /^(?:VE_|vw_|VW_|Mydetails_)/i.test(name)
  );
}

function sectionBody(content: string, heading: string): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start < 0) {
    return "";
  }
  const body: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (/^##\s+/.test(line)) {
      break;
    }
    body.push(line);
  }
  return body.join("\n").trim();
}

function cleanOverview(body: string): string {
  const paragraph = body
    .split(/\n\s*\n/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .find((part) => part !== "" && !part.startsWith("#"));
  if (!paragraph) {
    return "";
  }
  const plain = paragraph.replace(/[*_`]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return plain.length > 220 ? `${plain.slice(0, 217)}...` : plain;
}

function gapItems(body: string): string[] {
  const items: string[] = [];
  for (const line of body.split("\n")) {
    const match = /^\s*[-*]\s+(.+)$/.exec(line);
    if (match) {
      items.push(
        match[1]!
          .replace(/\*\*/g, "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .trim(),
      );
      continue;
    }
    if (items.length > 0 && line.trim() !== "" && !line.startsWith("#")) {
      items[items.length - 1] = `${items[items.length - 1]} ${line.trim()}`;
    }
  }
  return items;
}

function normalizeToken(raw: string): string | null {
  const trimmed = raw.trim().replace(/^\*+|\*+$/g, "").replace(/^\[|\]$/g, "");
  const parts = trimmed.split(".").filter(Boolean);
  const last = parts[parts.length - 1]?.replace(/^\*+|\*+$/g, "") ?? "";
  if (!isSimpleIdentifier(last)) {
    return null;
  }
  return last;
}

function remember(
  names: string[],
  seen: Set<string>,
  name: string,
): void {
  const key = name.toLowerCase();
  if (seen.has(key)) {
    return;
  }
  seen.add(key);
  names.push(name);
}

function collectFromText(
  text: string,
  tables: string[],
  tableSeen: Set<string>,
  procedures: GuideProcedure[],
  procedureSeen: Set<string>,
): void {
  const linkRe = /\/docs\/database\/([a-z0-9-]+)\/([A-Za-z0-9_]+)/g;
  for (const match of text.matchAll(linkRe)) {
    const database = match[1] ?? null;
    const name = match[2] ?? "";
    if (!isProcedureName(name)) {
      continue;
    }
    const key = name.toLowerCase();
    if (procedureSeen.has(key)) {
      continue;
    }
    procedureSeen.add(key);
    procedures.push({ name, database });
  }

  const tokens = text.match(/`([^`]+)`|\b[A-Za-z_][A-Za-z0-9_.]*\b/g) ?? [];
  for (const token of tokens) {
    const inner = token.startsWith("`") ? token.slice(1, -1) : token;
    for (const piece of inner.split(/[,/]| \/ /)) {
      const name = normalizeToken(piece.replace(/\(.*$/, ""));
      if (!name) {
        continue;
      }
      if (isProcedureName(name)) {
        const key = name.toLowerCase();
        if (!procedureSeen.has(key)) {
          procedureSeen.add(key);
          procedures.push({ name, database: null });
        }
        continue;
      }
      if (isTableName(name)) {
        remember(tables, tableSeen, name);
      }
    }
  }
}

function collectErTables(text: string, tables: string[], seen: Set<string>): void {
  const fence = /```mermaid\s*([\s\S]*?)```/g;
  const blocks = [...text.matchAll(fence)].map((match) => match[1] ?? "");
  const source = blocks.length > 0 ? blocks.join("\n") : text;
  for (const line of source.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("erDiagram")) {
      continue;
    }
    const relation = /^([A-Za-z_][A-Za-z0-9_]*)\s+[|o}{.-]+\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(
      trimmed,
    );
    if (relation) {
      for (const name of [relation[1], relation[2]]) {
        if (name && isTableName(name)) {
          remember(tables, seen, name);
        }
      }
    }
  }
}

export function parseFeatureGuide(content: string): ParsedFeatureGuide {
  if (content.trim() === "") {
    return { overview: "", knownGaps: [], tables: [], procedures: [] };
  }
  const tables: string[] = [];
  const tableSeen = new Set<string>();
  const procedures: GuideProcedure[] = [];
  const procedureSeen = new Set<string>();
  const stored = sectionBody(content, "Stored procedures & tables involved");
  const relations = sectionBody(content, "Table relationships");
  collectFromText(stored, tables, tableSeen, procedures, procedureSeen);
  collectFromText(relations, tables, tableSeen, procedures, procedureSeen);
  collectErTables(relations, tables, tableSeen);
  return {
    overview: cleanOverview(sectionBody(content, "Overview")),
    knownGaps: gapItems(sectionBody(content, "Known gaps")),
    tables,
    procedures,
  };
}
