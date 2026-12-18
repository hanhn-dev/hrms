/// <reference types="node" />

import { fileURLToPath } from 'node:url';

import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  alias: {
    '@hrms/database-inspector': fileURLToPath(
      new URL('../../packages/integrations/database-inspector/src/index.ts', import.meta.url),
    ),
    '@hrms/error-trace': fileURLToPath(
      new URL('../../packages/error-trace/src/index.ts', import.meta.url),
    ),
    '@hrms/error-trace/server': fileURLToPath(
      new URL('../../packages/error-trace/src/server.ts', import.meta.url),
    ),
  },
  clean: true,
  deps: {
    onlyBundle: false,
    alwaysBundle: [
      '@hrms/database-inspector',
      '@hrms/error-trace',
      '@hrms/error-trace/server',
    ],
    neverBundle: [
      'mssql',
      'mysql2',
      'pg',
      'oracledb',
      '@prisma/client',
      '@prisma/adapter-mssql',
      'tedious',
      '@hrms/db',
    ],
  },
  dts: false,
  fixedExtension: false,
  format: 'esm',
  hash: false,
  outDir: 'dist',
  platform: 'node',
  target: 'node20',
});
