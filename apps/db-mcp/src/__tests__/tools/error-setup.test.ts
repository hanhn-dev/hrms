import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';

import type { DatabaseMcpConfig } from '@hrms/database-inspector';

import { createServer } from '../../server.js';

const config: DatabaseMcpConfig = {
  engine: 'sqlite',
  connectionString: undefined,
  host: undefined,
  port: undefined,
  database: undefined,
  user: undefined,
  password: undefined,
  schema: undefined,
  ssl: false,
  trustServerCertificate: false,
  sqlitePath: ':memory:',
  allowExecute: false,
};

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

async function withClient(run: (client: Client) => Promise<void>): Promise<void> {
  const server = createServer(config);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    await run(client);
  } finally {
    await Promise.all([client.close(), server.close()]);
  }
}

describe('db_preview_error_setup / db_apply_error_setup gates', () => {
  it('refuses preview when DB_MCP_ALLOW_ERROR_SETUP is unset', async () => {
    delete process.env.DB_MCP_ALLOW_ERROR_SETUP;
    await withClient(async (client) => {
      const response = await client.callTool({
        name: 'db_preview_error_setup',
        arguments: {
          employerId: 1,
          hit: {
            message: 'x',
            path: 'a.sql',
            featureHint: 'leave',
            procedureName: null,
            functionName: null,
            conditionSummary: 'test',
          },
        },
      });
      const text = (response.content as Array<{ text: string }>)[0]?.text ?? '';
      const payload = JSON.parse(text) as { ok: boolean; error: string | null };
      expect(payload.ok).toBe(false);
      expect(payload.error).toMatch(/DB_MCP_ALLOW_ERROR_SETUP/i);
    });
  });

  it('refuses apply when writes are disabled', async () => {
    delete process.env.DB_MCP_ALLOW_ERROR_SETUP;
    await withClient(async (client) => {
      const response = await client.callTool({
        name: 'db_apply_error_setup',
        arguments: { token: 'not-a-real-token' },
      });
      const text = (response.content as Array<{ text: string }>)[0]?.text ?? '';
      const payload = JSON.parse(text) as { ok: boolean; error: string | null };
      expect(payload.ok).toBe(false);
      expect(payload.error).toMatch(/DB_MCP_ALLOW_ERROR_SETUP/i);
    });
  });
});
