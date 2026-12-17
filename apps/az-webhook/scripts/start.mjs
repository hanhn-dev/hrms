import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TUNNEL_NAME = 'az-webhook';
const children = [];
const isWin = process.platform === 'win32';

function log(msg) {
  console.log(`[az-webhook] ${msg}`);
}

/**
 * WinGet portable installs often leave `devtunnel` off PATH until a new shell.
 * Resolve PATH first, then common WinGet package / Links locations.
 */
function resolveDevtunnelPath() {
  try {
    const which = isWin ? 'where.exe' : 'which';
    const out = execFileSync(which, ['devtunnel'], {
      encoding: 'utf8',
      windowsHide: true,
      shell: false,
    });
    const first = out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    if (first && existsSync(first)) {
      return first;
    }
  } catch {
    // not on PATH
  }

  if (!isWin) {
    return null;
  }

  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) {
    return null;
  }

  const links = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'devtunnel.exe');
  if (existsSync(links)) {
    return links;
  }

  const packagesRoot = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (!existsSync(packagesRoot)) {
    return null;
  }

  for (const entry of readdirSync(packagesRoot)) {
    if (!entry.toLowerCase().includes('devtunnel')) {
      continue;
    }
    const candidate = path.join(packagesRoot, entry, 'devtunnel.exe');
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

function run(command, args, { shell = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: 'inherit',
      shell,
      windowsHide: true,
    });
    child.on('exit', (code, signal) => {
      if (signal) {
        reject(new Error(`exited via ${signal}`));
        return;
      }
      if (code !== 0 && code !== null) {
        reject(new Error(`${command} exit code ${code}`));
        return;
      }
      resolve();
    });
    child.on('error', reject);
  });
}

function spawnLongRunning(command, args, label, { shell = false } = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell,
    windowsHide: true,
  });
  children.push(child);

  const prefix = (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.length > 0) {
        console.log(`[${label}] ${line}`);
        if (label === 'devtunnel') {
          const match = line.match(/Connect via browser:\s*(https:\/\/\S+)/i);
          if (match?.[1]) {
            const base = match[1].replace(/\/$/, '');
            console.log('');
            console.log('[az-webhook] ========== ADO Service Hook ==========');
            console.log(`[az-webhook] URL:    ${base}/hooks/ado`);
            console.log(
              '[az-webhook] Header: X-Webhook-Secret = (ADO_WEBHOOK_SECRET from .env)',
            );
            console.log(
              '[az-webhook] Trigger: Pull request created → Web Hooks → Test',
            );
            console.log('[az-webhook] ========================================');
            console.log('');
          }
        }
      }
    }
  };
  child.stdout?.on('data', prefix);
  child.stderr?.on('data', prefix);
  child.on('exit', (code, signal) => {
    log(`${label} stopped (code=${code ?? 'null'} signal=${signal ?? 'null'})`);
  });
  return child;
}

function tryDevtunnel(devtunnelPath, args) {
  try {
    execFileSync(devtunnelPath, args, {
      stdio: 'pipe',
      windowsHide: true,
      encoding: 'utf8',
    });
    return true;
  } catch {
    return false;
  }
}

async function readPort() {
  try {
    const env = await readFile(path.join(root, '.env'), 'utf8');
    const match = env.match(/^PORT=(\d+)\s*$/m);
    if (match?.[1]) {
      return Number(match[1]);
    }
  } catch {
    // default
  }
  return 8787;
}

function freePortIfBusy(port) {
  if (!isWin) {
    return;
  }
  try {
    const out = execFileSync('netstat', ['-ano'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    const needle = `127.0.0.1:${port}`;
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes(needle) || !line.includes('LISTENING')) {
        continue;
      }
      const parts = line.trim().split(/\s+/);
      const pid = parts.at(-1);
      if (pid && /^\d+$/.test(pid) && pid !== '0') {
        pids.add(pid);
      }
    }
    for (const pid of pids) {
      log(`Port ${port} busy (PID ${pid}) — stopping previous listener...`);
      try {
        execFileSync('taskkill', ['/PID', pid, '/F'], {
          stdio: 'ignore',
          windowsHide: true,
        });
      } catch {
        // ignore race
      }
    }
  } catch {
    // ignore probe failures
  }
}

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function ensureTunnel(port) {
  const devtunnelPath = resolveDevtunnelPath();
  if (!devtunnelPath) {
    log(
      'devtunnel CLI not found — local server only. Install: winget install Microsoft.devtunnel',
    );
    log(
      `After install + "devtunnel user login", re-run npm run webhook (tunnel "${TUNNEL_NAME}" will be created automatically).`,
    );
    return false;
  }

  log(`Using Dev Tunnel CLI: ${devtunnelPath}`);

  let userShow = '';
  try {
    userShow = execFileSync(devtunnelPath, ['user', 'show'], {
      encoding: 'utf8',
      windowsHide: true,
    });
  } catch (error) {
    userShow = error instanceof Error ? error.message : String(error);
  }
  if (/not logged in/i.test(userShow)) {
    log('Dev Tunnel CLI is installed but you are not logged in.');
    log(`Run once (interactive browser login): "${devtunnelPath}" user login`);
    log('Then re-run: npm run webhook');
    return false;
  }

  if (!tryDevtunnel(devtunnelPath, ['show', TUNNEL_NAME])) {
    log(`Creating named Dev Tunnel "${TUNNEL_NAME}"...`);
    try {
      await run(devtunnelPath, ['create', TUNNEL_NAME, '--allow-anonymous']);
      await run(devtunnelPath, [
        'port',
        'create',
        TUNNEL_NAME,
        '-p',
        String(port),
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log(
        `Could not create Dev Tunnel (${message}). Run "devtunnel user login" once, then retry.`,
      );
      return false;
    }
  }

  log(`Hosting Dev Tunnel "${TUNNEL_NAME}" → 127.0.0.1:${port}`);
  spawnLongRunning(devtunnelPath, ['host', TUNNEL_NAME], 'devtunnel');
  return true;
}

async function main() {
  log('Ensuring .env...');
  await run(process.execPath, [path.join(root, 'scripts/ensure-env.mjs')]);

  log('Building...');
  await run(isWin ? 'npm.cmd' : 'npm', ['run', 'build'], { shell: isWin });

  const port = await readPort();
  freePortIfBusy(port);

  log(`Starting server on 127.0.0.1:${port}...`);
  const server = spawnLongRunning(
    process.execPath,
    ['--env-file=.env', path.join(root, 'dist/index.js')],
    'server',
  );

  await new Promise((resolve) => setTimeout(resolve, 500));
  if (server.exitCode !== null) {
    log('Server exited early (is the port already in use?).');
    shutdown(1);
  }

  await ensureTunnel(port);

  log(`Ready — health http://127.0.0.1:${port}/health`);
  log('Ctrl+C stops server and tunnel.');

  await new Promise(() => {
    // keep alive
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[az-webhook] start failed: ${message}`);
  shutdown(1);
});
