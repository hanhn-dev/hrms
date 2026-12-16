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

describe('db_execute_select', () => {
  const databases: SqliteTestDatabase[] = [];

  afterEach(() => {
    while (databases.length > 0) {
      databases.pop()?.cleanup();
    }
  });

  it('returns SELECT rows through the MCP tool surface', async () => {
    const db = createSqliteTestDatabase(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
      INSERT INTO users (id, email) VALUES (1, 'a@example.com');
    `);
    databases.push(db);

    const session = await connectClientAndServer(db.config);

    try {
      const result = await session.client.callTool({
        name: 'db_execute_select',
        arguments: {
          sql: 'SELECT id, email FROM users',
          maxRows: 10,
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;
      const parsed = JSON.parse(content[0]!.text) as {
        rows: Array<{ id: number; email: string }>;
        rowCount: number;
        truncated: boolean;
      };

      expect(result.isError).toBeFalsy();
      expect(parsed.rowCount).toBe(1);
      expect(parsed.truncated).toBe(false);
      expect(parsed.rows).toEqual([{ id: 1, email: 'a@example.com' }]);
    } finally {
      await session.close();
    }
  });

  it('returns an error envelope for forbidden SQL', async () => {
    const db = createSqliteTestDatabase('CREATE TABLE users (id INTEGER PRIMARY KEY);');
    databases.push(db);

    const session = await connectClientAndServer(db.config);

    try {
      const result = await session.client.callTool({
        name: 'db_execute_select',
        arguments: {
          sql: 'DELETE FROM users',
        },
      });
      const content = result.content as Array<{ type: 'text'; text: string }>;
      const parsed = JSON.parse(content[0]!.text) as { ok: boolean; error: string | null };

      expect(parsed.ok).toBe(false);
      expect(parsed.error).toMatch(/SELECT/i);
    } finally {
      await session.close();
    }
  });
});
