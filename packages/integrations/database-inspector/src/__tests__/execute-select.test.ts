import { afterEach, describe, expect, it } from 'vitest';

import { executeSelect } from '../execute-select.js';
import { createSqliteTestDatabase, type SqliteTestDatabase } from './sqliteTestDb.js';

describe('executeSelect', () => {
  const databases: SqliteTestDatabase[] = [];

  afterEach(() => {
    while (databases.length > 0) {
      databases.pop()?.cleanup();
    }
  });

  it('returns capped rows for a SQLite SELECT', async () => {
    const db = createSqliteTestDatabase(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
      INSERT INTO users (id, email) VALUES (1, 'a@example.com'), (2, 'b@example.com'), (3, 'c@example.com');
    `);
    databases.push(db);

    const result = await executeSelect(db.config, {
      sql: 'SELECT id, email FROM users ORDER BY id',
      maxRows: 2,
    });

    expect(result.rowCount).toBe(2);
    expect(result.truncated).toBe(true);
    expect(result.maxRows).toBe(2);
    expect(result.rows).toEqual([
      { id: 1, email: 'a@example.com' },
      { id: 2, email: 'b@example.com' },
    ]);
    expect(result.queryScript).toContain('LIMIT 3');
  });

  it('rejects mutating SQL', async () => {
    const db = createSqliteTestDatabase('CREATE TABLE users (id INTEGER PRIMARY KEY);');
    databases.push(db);

    await expect(
      executeSelect(db.config, { sql: 'DELETE FROM users' }),
    ).rejects.toThrow(/SELECT/i);
  });
});
