import { mkdtemp, rm } from 'node:fs/promises';
import http, { type Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WEBHOOK_SECRET_HEADER } from '../auth.js';
import type { AppConfig } from '../config.js';
import type { NormalizedPrEvent } from '../schema.js';
import { createWebhookServer } from '../server.js';
import { createEventStore, type EventStore } from '../store.js';

const SECRET = 'test-secret-at-least-16';

async function listen(server: Server): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('expected TCP address');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      }),
  };
}

describe('az-webhook server', () => {
  let dataDir: string;
  let store: EventStore;
  let server: Server;
  let baseUrl: string;
  let close: () => Promise<void>;
  let notify: ReturnType<typeof vi.fn<(event: NormalizedPrEvent) => Promise<void>>>;

  const config: AppConfig = {
    port: 0,
    host: '127.0.0.1',
    webhookSecret: SECRET,
    bodyLimitBytes: 1024,
    toastEnabled: true,
  };

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'az-webhook-'));
    store = await createEventStore({ dataDir });
    notify = vi.fn(async (_event: NormalizedPrEvent) => undefined);
    server = createWebhookServer({
      config,
      store,
      startedAtMs: Date.now(),
      notify,
    });
    ({ baseUrl, close } = await listen(server));
  });

  afterEach(async () => {
    await close();
    await rm(dataDir, { recursive: true, force: true });
  });

  async function postHook(
    body: unknown,
    options?: {
      secret?: string | null;
      contentLength?: number;
      rawBody?: string;
    },
  ): Promise<Response> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options?.secret !== null) {
      headers[WEBHOOK_SECRET_HEADER] = options?.secret ?? SECRET;
    }

    const payload = options?.rawBody ?? JSON.stringify(body);
    headers['Content-Length'] = String(
      options?.contentLength ?? Buffer.byteLength(payload, 'utf8'),
    );

    return fetch(`${baseUrl}/hooks/ado`, {
      method: 'POST',
      headers,
      body: payload,
    });
  }

  it('rejects missing secret with 401', async () => {
    const response = await postHook(
      { eventType: 'git.pullrequest.created', id: '1' },
      { secret: null },
    );
    expect(response.status).toBe(401);
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects wrong secret with 401', async () => {
    const response = await postHook(
      { eventType: 'git.pullrequest.created', id: '1' },
      { secret: 'wrong-secret-value!!' },
    );
    expect(response.status).toBe(401);
  });

  it('accepts PR created, stores event, and toasts', async () => {
    const response = await postHook({
      id: 'evt-1',
      eventType: 'git.pullrequest.created',
      resource: {
        pullRequestId: 42,
        title: 'Add webhook receiver',
        createdBy: { displayName: 'Hanh' },
        repository: { name: 'hrms' },
        _links: { web: { href: 'https://dev.azure.com/org/project/_git/hrms/pullrequest/42' } },
      },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      duplicate: false,
    });
    expect(notify).toHaveBeenCalledOnce();
    expect(store.size()).toBe(1);

    const eventsResponse = await fetch(`${baseUrl}/events?limit=10`);
    expect(eventsResponse.status).toBe(200);
    const body = (await eventsResponse.json()) as {
      events: Array<{ pullRequestId: number; title: string }>;
    };
    expect(body.events).toHaveLength(1);
    expect(body.events[0]?.pullRequestId).toBe(42);
    expect(body.events[0]?.title).toBe('Add webhook receiver');
  });

  it('treats replay of same id as duplicate without second toast', async () => {
    const payload = {
      id: 'evt-dup',
      eventType: 'git.pullrequest.created',
      resource: { pullRequestId: 7, title: 'Dup' },
    };

    expect((await postHook(payload)).status).toBe(200);
    expect(notify).toHaveBeenCalledTimes(1);

    const second = await postHook(payload);
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({
      ok: true,
      duplicate: true,
    });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(store.size()).toBe(1);
  });

  it('rejects oversized body with 413', async () => {
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }

    const oversized = 'x'.repeat(config.bodyLimitBytes + 1);
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: address.port,
          path: '/hooks/ado',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [WEBHOOK_SECRET_HEADER]: SECRET,
            'Content-Length': Buffer.byteLength(oversized, 'utf8'),
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => {
            resolve(res.statusCode ?? 0);
          });
        },
      );
      req.on('error', reject);
      req.end(oversized);
    });

    expect(status).toBe(413);
    expect(notify).not.toHaveBeenCalled();
  });

  it('ignores unknown event types with 200', async () => {
    const response = await postHook({
      id: 'evt-other',
      eventType: 'build.complete',
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      ignored: true,
    });
    expect(notify).not.toHaveBeenCalled();
    expect(store.size()).toBe(0);
  });

  it('exposes health', async () => {
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      uptimeSec: number;
      eventsStoredApprox: number;
    };
    expect(body.ok).toBe(true);
    expect(body.uptimeSec).toBeGreaterThanOrEqual(0);
    expect(body.eventsStoredApprox).toBe(0);
  });
});

describe('loadConfig', () => {
  it('requires a sufficiently long secret', async () => {
    const { loadConfig } = await import('../config.js');
    expect(() =>
      loadConfig({
        ADO_WEBHOOK_SECRET: 'short',
      }),
    ).toThrow(/ADO_WEBHOOK_SECRET/);
  });

  it('loads defaults for port and body limit', async () => {
    const { loadConfig } = await import('../config.js');
    const config = loadConfig({
      ADO_WEBHOOK_SECRET: SECRET,
    });
    expect(config.port).toBe(8787);
    expect(config.bodyLimitBytes).toBe(262_144);
    expect(config.toastEnabled).toBe(true);
    expect(config.host).toBe('127.0.0.1');
  });
});
