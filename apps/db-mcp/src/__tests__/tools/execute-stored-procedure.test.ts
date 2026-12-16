import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';

import { createServer } from '../../server.js';
import { createSqliteTestDatabase, type SqliteTestDatabase } from '../sqliteTestDb.js';

async function connectClientAndServer(config: Parameters<typeof createServer>[0]) {
  const server = createServer(config);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  return {
    client,
    server,
    close: async () => {
      await Promise.all([client.close(), server.close()]);
    },
  };
}

describe('db_execute_stored_procedure', () => {
  const databases: SqliteTestDatabase[] = [];

  afterEach(() => {
    while (databases.length > 0) {
      databases.pop()?.cleanup();
    }
  });

  it('refuses execute when DB_MCP_ALLOW_EXECUTE is false', async () => {
    const db = createSqliteTestDatabase('PRAGMA foreign_keys = ON;');
    databases.push(db);

    const session = await connectClientAndServer(db.config);

    try {
      const result = await session.client.callTool({
        name: 'db_execute_stored_procedure',
        arguments: {
          schema: 'main',
          name: 'sync_users',
          payload: { LoginId: 1 },
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;
      const parsed = JSON.parse(content[0]!.text) as { ok: boolean; error: string | null; operation: string };

      expect(result.isError).toBeFalsy();
      expect(parsed.ok).toBe(false);
      expect(parsed.operation).toBe('db_execute_stored_procedure');
      expect(parsed.error).toContain('DB_MCP_ALLOW_EXECUTE=true');
    } finally {
      await session.close();
    }
  });

  it('returns the SQLite unsupported stored-procedure execute response when execute is allowed', async () => {
    const db = createSqliteTestDatabase('PRAGMA foreign_keys = ON;');
    databases.push(db);

    const session = await connectClientAndServer({ ...db.config, allowExecute: true });

    try {
      const result = await session.client.callTool({
        name: 'db_execute_stored_procedure',
        arguments: {
          schema: 'main',
          name: 'sync_users',
          payload: { LoginId: 1 },
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;
      const parsed = JSON.parse(content[0]!.text) as { ok: boolean; error: string | null; operation: string };

      expect(result.isError).toBeFalsy();
      expect(parsed.ok).toBe(false);
      expect(parsed.operation).toBe('db_execute_stored_procedure');
      expect(parsed.error).toContain('not implemented for sqlite');
    } finally {
      await session.close();
    }
  });
});
