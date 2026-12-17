import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './config.js';
import { log } from './log.js';
import { createWebhookServer } from './server.js';
import { createEventStore } from './store.js';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main(): Promise<void> {
  const config = loadConfig();
  const store = await createEventStore({
    dataDir: path.join(appRoot, '.local'),
  });
  const startedAtMs = Date.now();
  const server = createWebhookServer({ config, store, startedAtMs });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  log('info', 'server_listening', {
    host: config.host,
    port: config.port,
    toastEnabled: config.toastEnabled,
    bodyLimitBytes: config.bodyLimitBytes,
  });

  const shutdown = (): void => {
    log('info', 'server_shutting_down');
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  log('error', 'server_boot_failed', { error: message });
  process.exit(1);
});
