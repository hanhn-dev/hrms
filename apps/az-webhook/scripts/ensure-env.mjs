import { copyFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
const examplePath = path.join(root, '.env.example');

try {
  await access(envPath);
} catch {
  await copyFile(examplePath, envPath);
  const secret = randomBytes(32).toString('hex');
  const contents = await readFile(envPath, 'utf8');
  await writeFile(
    envPath,
    contents.replace(/^ADO_WEBHOOK_SECRET=.*$/m, `ADO_WEBHOOK_SECRET=${secret}`),
    'utf8',
  );
  console.error(
    `[az-webhook] Created .env with a generated ADO_WEBHOOK_SECRET. Use the same value as the Service Hook X-Webhook-Secret header.`,
  );
}
