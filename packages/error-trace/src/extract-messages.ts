import { createHash } from "node:crypto";
import {
  classifyLayer,
  extractConditionWindow,
  extractContainingFunction,
  extractProcedureName,
  extractTableNames,
  featureHintFromPath,
  snippetAroundLine,
  summarizeCondition,
} from "./heuristics.ts";
import {
  MIN_ERROR_MESSAGE_LENGTH,
  type ErrorCatalogEntry,
  type ErrorSourceRoot,
} from "./types.ts";

export type MessageCandidate = {
  message: string;
  line: number;
};

// Quote-aware: a "..." string may contain apostrophes (Couldn't), and '...' may contain ".
const JS_PATTERNS: RegExp[] = [
  /(?:message|ErrorMsg|ErrorMessage)\s*[:=]\s*"([^"]{12,})"/g,
  /(?:message|ErrorMsg|ErrorMessage)\s*[:=]\s*'([^']{12,})'/g,
  /(?:message|ErrorMsg|ErrorMessage)\s*[:=]\s*`([^`]{12,})`/g,
  /throw\s+new\s+\w+\s*\(\s*"([^"]{12,})"/g,
  /throw\s+new\s+\w+\s*\(\s*'([^']{12,})'/g,
  /(?:^|[^\w$.])new\s+Error\s*\(\s*"([^"]{12,})"/g,
  /(?:^|[^\w$.])new\s+Error\s*\(\s*'([^']{12,})'/g,
  /ToastsStore\.error\s*\(\s*"([^"]{12,})"/g,
  /ToastsStore\.error\s*\(\s*'([^']{12,})'/g,
  /(?:showError|notifyError|setError)\s*\(\s*"([^"]{12,})"/g,
  /(?:showError|notifyError|setError)\s*\(\s*'([^']{12,})'/g,
];

const SQL_PATTERNS: RegExp[] = [
  /ErrorMessage\s*=\s*N?'([^']{12,})'/gi,
  /ErrorMsg\s*=\s*N?'([^']{12,})'/gi,
  // My Details and similar SPs assign user text to @UnProcessedIDs / @emessage, not ErrorMessage.
  /@\w*(?:Error|UnProcessed|Message|Msg|emessage)\w*\s*=\s*N?'([^']{12,})'/gi,
  /RAISERROR\s*\(\s*N?'([^']{12,})'/gi,
  /THROW\s+\d+\s*,\s*N?'([^']{12,})'/gi,
  // Concatenated branches: else 'The Records Were Unprocessed…' + cast(...)
  /(?:else|then)\s+N?'([A-Za-z][^']{11,})'/gi,
];

const CS_PATTERNS: RegExp[] = [
  /throw\s+new\s+\w+Exception\s*\(\s*"([^"]{12,})"/g,
  /(?:ErrorMessage|Message)\s*=\s*"([^"]{12,})"/g,
];

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function isUsefulMessage(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length < MIN_ERROR_MESSAGE_LENGTH) {
    return false;
  }
  if (!/[A-Za-z]/.test(trimmed)) {
    return false;
  }
  // Pure format templates / placeholders
  if (/^[%${}0-9\s._\-:/\\]+$/.test(trimmed)) {
    return false;
  }
  if ((trimmed.match(/\{[0-9]+\}/g) ?? []).length >= 3 && trimmed.replace(/\{[0-9]+\}/g, "").trim().length < 8) {
    return false;
  }
  // Skip SQL object / identifier fragments mistaken for user text
  if (/^(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|JOIN|INTO|VALUES|EXEC|EXECUTE)\b/i.test(trimmed)) {
    return false;
  }
  return true;
}

function collectFromPatterns(text: string, patterns: RegExp[], groupIndex: number): MessageCandidate[] {
  const hits: MessageCandidate[] = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const message = (match[groupIndex] ?? "").trim();
      if (!isUsefulMessage(message)) {
        continue;
      }
      hits.push({
        message,
        line: lineNumberAt(text, match.index),
      });
    }
  }
  return hits;
}

export function extractMessageCandidates(filePath: string, text: string): MessageCandidate[] {
  const lower = filePath.replace(/\\/g, "/").toLowerCase();
  let raw: MessageCandidate[] = [];
  if (lower.endsWith(".sql")) {
    raw = collectFromPatterns(text, SQL_PATTERNS, 1);
  } else if (lower.endsWith(".cs")) {
    raw = collectFromPatterns(text, CS_PATTERNS, 1);
  } else if (/\.(js|ts|tsx|aspx|resx)$/.test(lower)) {
    raw = collectFromPatterns(text, JS_PATTERNS, 1);
  } else {
    return [];
  }

  const seen = new Set<string>();
  const unique: MessageCandidate[] = [];
  for (const hit of raw) {
    const key = `${hit.line}\n${hit.message}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(hit);
  }
  return unique;
}

export function catalogEntryId(path: string, line: number, message: string): string {
  return createHash("sha1").update(`${path}\0${line}\0${message}`).digest("hex").slice(0, 16);
}

const MAX_SNIPPET_CHARS = 400;
const MAX_EXCERPT_CHARS = 1_200;

function clip(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max - 1)}…`;
}

export function buildCatalogEntry(input: {
  relativePath: string;
  text: string;
  message: string;
  line: number;
  sourceRoot: ErrorSourceRoot;
}): ErrorCatalogEntry {
  const window = extractConditionWindow(input.text, input.line);
  const excerpt = clip(window.excerpt, MAX_EXCERPT_CHARS);
  const haystack = `${input.relativePath}\n${excerpt}\n${input.message}`;
  const functionName = extractContainingFunction(input.relativePath, input.text, input.line);
  const procedureName = extractProcedureName(input.relativePath, haystack);
  return {
    id: catalogEntryId(input.relativePath, input.line, input.message),
    message: input.message,
    path: input.relativePath.replace(/\\/g, "/"),
    line: input.line,
    layer: classifyLayer(input.relativePath),
    sourceRoot: input.sourceRoot,
    functionName,
    snippet: clip(snippetAroundLine(input.text, input.line), MAX_SNIPPET_CHARS),
    conditionSummary: summarizeCondition(excerpt),
    conditionExcerpt: excerpt,
    featureHint: featureHintFromPath(input.relativePath, haystack),
    procedureName,
    tables: extractTableNames(excerpt),
  };
}
