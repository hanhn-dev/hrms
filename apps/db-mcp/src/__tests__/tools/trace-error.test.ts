import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { DatabaseMcpConfig } from '@hrms/database-inspector';
import { resetErrorCatalogCache } from '@hrms/error-trace/server';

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

describe('db_trace_error', () => {
  it('scores catalog hits and attaches a reproduce plan', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'error-catalog-'));
    const catalogPath = path.join(dir, 'error-catalog.json');
    writeFileSync(
      catalogPath,
      JSON.stringify({
        generatedAt: '2026-01-01T00:00:00.000Z',
        sourceRoot: 'D:/source',
        dbRoot: 'D:/db',
        entryCount: 1,
        entries: [
          {
            id: 'abc123',
            message: 'The Record Was Unprocessed Due To Invalid Data',
            path: 'HRMS-DATABASE/STOREPROCEDURE/Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails.sql',
            line: 174,
            layer: 'database',
            sourceRoot: 'db',
            functionName: 'Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails',
            snippet: "SET @UnProcessedIDs='The Record Was Unprocessed Due To Invalid Data'",
            conditionSummary: 'Emitted when a null / missing value check fails.',
            conditionExcerpt: "IF @ErrorMessage IS NOT NULL\nBEGIN\n  SET @UnProcessedIDs='…'\nEND",
            featureHint: 'my-details',
            procedureName: 'Usp_Mydetails_Enhanced_UpdateCurrentEmploymentDetails',
            tables: ['TEmployee'],
          },
        ],
      }),
    );
    resetErrorCatalogCache();

    const server = createServer(config);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const response = await client.callTool({
        name: 'db_trace_error',
        arguments: {
          query: 'The Record Was Unprocessed Due To Invalid Data',
          catalogPath,
          includeLocalScan: false,
          includeLiveDb: false,
          enrichPlan: true,
        },
      });
      const text = (response.content as Array<{ text: string }>)[0]?.text ?? '';
      const payload = JSON.parse(text) as {
        hits: Array<{ message: string; recipe?: { whyItFires: string }; plan?: { goal: string } }>;
      };
      expect(payload.hits.length).toBeGreaterThan(0);
      expect(payload.hits[0]?.message).toMatch(/Unprocessed/i);
      expect(payload.hits[0]?.recipe?.whyItFires).toMatch(/Current Employment/i);
      expect(payload.hits[0]?.plan?.goal).toMatch(/Make/);
    } finally {
      await Promise.all([client.close(), server.close()]);
      resetErrorCatalogCache();
    }
  });
});
