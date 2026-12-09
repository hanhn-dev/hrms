import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type OperatorWriteMeta = {
  action: string;
  employerId?: number;
  detail?: Record<string, unknown>;
};

export type OperatorWriteActor = {
  oid: string;
  name: string | null;
  email: string | null;
};

export type OperatorWriteLogEntry = {
  kind: "backstage.operator-write";
  at: string;
  environment: string;
  action: string;
  employerId: number | null;
  detail: Record<string, unknown> | null;
  operator: {
    oid: string | null;
    name: string | null;
    email: string | null;
  };
};

const LOG_DIR = path.join(process.cwd(), ".operator-writes");
const LOG_FILE = path.join(LOG_DIR, "operator-writes.jsonl");

export function buildOperatorWriteLogEntry(
  environment: string,
  meta: OperatorWriteMeta,
  user: OperatorWriteActor | null,
): OperatorWriteLogEntry {
  return {
    kind: "backstage.operator-write",
    at: new Date().toISOString(),
    environment,
    action: meta.action,
    employerId: meta.employerId ?? null,
    detail: meta.detail ?? null,
    operator: {
      oid: user?.oid ?? null,
      name: user?.name ?? null,
      email: user?.email ?? null,
    },
  };
}

export async function appendOperatorWriteLog(
  entry: OperatorWriteLogEntry,
): Promise<void> {
  const line = `${JSON.stringify(entry)}\n`;
  console.info(line.trimEnd());
  try {
    await mkdir(LOG_DIR, { recursive: true });
    await appendFile(LOG_FILE, line, "utf8");
  } catch (error) {
    console.warn("backstage.operator-write file append failed", error);
  }
}
