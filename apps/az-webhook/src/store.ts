import { mkdir, appendFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';

import type { NormalizedPrEvent } from './schema.js';

const DEFAULT_RECENT_TAIL_BYTES = 512_000;

export type EventStore = {
  append(event: NormalizedPrEvent): Promise<void>;
  has(eventKey: string): boolean;
  recent(limit: number): Promise<NormalizedPrEvent[]>;
  size(): number;
};

export async function createEventStore(options: {
  dataDir: string;
  fileName?: string;
  recentTailBytes?: number;
}): Promise<EventStore> {
  const fileName = options.fileName ?? 'events.jsonl';
  const recentTailBytes = options.recentTailBytes ?? DEFAULT_RECENT_TAIL_BYTES;
  const filePath = path.join(options.dataDir, fileName);
  const seen = new Set<string>();

  await mkdir(options.dataDir, { recursive: true });
  await loadRecentKeys(filePath, recentTailBytes, seen);

  return {
    async append(event) {
      seen.add(event.eventKey);
      await appendFile(filePath, `${JSON.stringify(event)}\n`, 'utf8');
    },
    has(eventKey) {
      return seen.has(eventKey);
    },
    async recent(limit) {
      const events = await readAllEvents(filePath);
      if (limit <= 0) {
        return [];
      }
      return events.slice(-limit).reverse();
    },
    size() {
      return seen.size;
    },
  };
}

async function loadRecentKeys(
  filePath: string,
  recentTailBytes: number,
  seen: Set<string>,
): Promise<void> {
  try {
    await access(filePath);
  } catch {
    return;
  }

  const content = await readFile(filePath, 'utf8');
  const slice =
    content.length > recentTailBytes
      ? content.slice(content.length - recentTailBytes)
      : content;
  const lines = slice.split('\n');
  // If we sliced mid-line, drop the first partial line.
  const start = content.length > recentTailBytes ? 1 : 0;

  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i]?.trim();
    if (!line) {
      continue;
    }
    try {
      const parsed = JSON.parse(line) as { eventKey?: unknown };
      if (typeof parsed.eventKey === 'string' && parsed.eventKey.length > 0) {
        seen.add(parsed.eventKey);
      }
    } catch {
      // Ignore corrupt trailing lines from partial writes.
    }
  }
}

async function readAllEvents(filePath: string): Promise<NormalizedPrEvent[]> {
  try {
    await access(filePath);
  } catch {
    return [];
  }

  const content = await readFile(filePath, 'utf8');
  const events: NormalizedPrEvent[] = [];

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    try {
      events.push(JSON.parse(trimmed) as NormalizedPrEvent);
    } catch {
      // Skip corrupt lines.
    }
  }

  return events;
}
