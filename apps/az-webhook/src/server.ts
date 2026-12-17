import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';

import { secretsMatch, WEBHOOK_SECRET_HEADER } from './auth.js';
import type { AppConfig } from './config.js';
import { log } from './log.js';
import { showWindowsToast } from './notify.js';
import {
  AdoWebhookPayloadSchema,
  isKnownPrEvent,
  normalizeEvent,
  shouldToast,
} from './schema.js';
import type { EventStore } from './store.js';

export type WebhookServerDeps = {
  config: AppConfig;
  store: EventStore;
  startedAtMs: number;
  notify?: (event: Parameters<typeof showWindowsToast>[0]) => Promise<void>;
};

function readHeader(
  req: IncomingMessage,
  name: string,
): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: Record<string, unknown>,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readBody(
  req: IncomingMessage,
  limitBytes: number,
): Promise<{ ok: true; buffer: Buffer } | { ok: false; status: 413 | 400 }> {
  const contentLengthHeader = readHeader(req, 'content-length');
  if (contentLengthHeader !== undefined) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > limitBytes) {
      return { ok: false, status: 413 };
    }
  }

  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > limitBytes) {
      return { ok: false, status: 413 };
    }
    chunks.push(buf);
  }

  return { ok: true, buffer: Buffer.concat(chunks) };
}

function parseLimit(url: URL): number {
  const raw = url.searchParams.get('limit');
  if (raw === null || raw === '') {
    return 50;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 50;
  }
  return Math.min(Math.floor(parsed), 200);
}

export function createWebhookServer(deps: WebhookServerDeps): Server {
  const notify = deps.notify ?? showWindowsToast;

  return createServer((req, res) => {
    void handleRequest(req, res, deps, notify);
  });
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: WebhookServerDeps,
  notify: NonNullable<WebhookServerDeps['notify']>,
): Promise<void> {
  const started = Date.now();
  const method = req.method ?? 'GET';
  const host = req.headers.host ?? '127.0.0.1';
  const url = new URL(req.url ?? '/', `http://${host}`);

  try {
    if (method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        uptimeSec: Math.floor((Date.now() - deps.startedAtMs) / 1000),
        eventsStoredApprox: deps.store.size(),
      });
      return;
    }

    if (method === 'GET' && url.pathname === '/events') {
      const events = await deps.store.recent(parseLimit(url));
      sendJson(res, 200, { ok: true, events });
      return;
    }

    if (method === 'POST' && url.pathname === '/hooks/ado') {
      await handleAdoHook(req, res, deps, notify, started);
      return;
    }

    sendJson(res, 404, { ok: false, error: 'not_found' });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log('error', 'request_failed', {
      method,
      path: url.pathname,
      error: message,
      durationMs: Date.now() - started,
    });
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: 'internal_error' });
    }
  }
}

async function handleAdoHook(
  req: IncomingMessage,
  res: ServerResponse,
  deps: WebhookServerDeps,
  notify: NonNullable<WebhookServerDeps['notify']>,
  started: number,
): Promise<void> {
  const providedSecret = readHeader(req, WEBHOOK_SECRET_HEADER);
  if (!secretsMatch(deps.config.webhookSecret, providedSecret)) {
    log('warn', 'webhook_unauthorized', {
      durationMs: Date.now() - started,
    });
    sendJson(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }

  const bodyResult = await readBody(req, deps.config.bodyLimitBytes);
  if (!bodyResult.ok) {
    log('warn', 'webhook_body_rejected', {
      status: bodyResult.status,
      durationMs: Date.now() - started,
    });
    sendJson(res, bodyResult.status, {
      ok: false,
      error: bodyResult.status === 413 ? 'payload_too_large' : 'bad_request',
    });
    // Drain/abort leftover bytes so the socket does not stall after 413.
    req.resume();
    return;
  }

  let json: unknown;
  try {
    json =
      bodyResult.buffer.length === 0
        ? null
        : JSON.parse(bodyResult.buffer.toString('utf8'));
  } catch {
    sendJson(res, 400, { ok: false, error: 'invalid_json' });
    return;
  }

  const parsed = AdoWebhookPayloadSchema.safeParse(json);
  if (!parsed.success) {
    sendJson(res, 400, { ok: false, error: 'invalid_payload' });
    return;
  }

  const payload = parsed.data;

  if (!isKnownPrEvent(payload.eventType)) {
    log('info', 'webhook_ignored_event', {
      eventType: payload.eventType,
      durationMs: Date.now() - started,
    });
    sendJson(res, 200, { ok: true, ignored: true });
    return;
  }

  const event = normalizeEvent(payload);

  if (deps.store.has(event.eventKey)) {
    log('info', 'webhook_duplicate', {
      eventType: event.eventType,
      prId: event.pullRequestId,
      eventKey: event.eventKey,
      durationMs: Date.now() - started,
    });
    sendJson(res, 200, { ok: true, duplicate: true });
    return;
  }

  await deps.store.append(event);

  if (deps.config.toastEnabled && shouldToast(event.eventType)) {
    await notify(event);
  }

  log('info', 'webhook_accepted', {
    eventType: event.eventType,
    prId: event.pullRequestId,
    eventKey: event.eventKey,
    durationMs: Date.now() - started,
  });

  sendJson(res, 200, { ok: true, duplicate: false });
}
