# az-webhook

Personal local receiver for Azure DevOps **Service Hooks**. Listens on `127.0.0.1` only; use a **Microsoft Dev Tunnel** so ADO can POST to your machine when a pull request is created.

## Setup

```bash
cd apps/az-webhook
cp .env.example .env
```

Generate a secret and put it in `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ADO_WEBHOOK_SECRET` | Yes | — | Shared secret (≥ 16 chars). Must match the Service Hook `X-Webhook-Secret` header. |
| `PORT` | No | `8787` | Local listen port (`127.0.0.1` only). |
| `BODY_LIMIT_BYTES` | No | `262144` | Max webhook body size. |
| `TOAST_ENABLED` | No | `true` | Windows balloon toast on `git.pullrequest.created`. |

### One command (from monorepo root)

```bash
npm run webhook
```

That single command:

1. Creates `.env` if missing (with a generated secret)
2. Builds `az-webhook`
3. Starts the server on `127.0.0.1:8787`
4. Creates/hosts the named Microsoft Dev Tunnel `az-webhook` when the `devtunnel` CLI is installed and you have run `devtunnel user login` once

If Dev Tunnels is not installed / not logged in yet:

```bash
winget install Microsoft.devtunnel
# Open a new terminal if `devtunnel` is not on PATH, or use the full WinGet path.
devtunnel user login
npm run webhook
```

`npm run webhook` also finds the WinGet portable install under `%LOCALAPPDATA%\Microsoft\WinGet\Packages\` when PATH is stale.

Server-only (no tunnel orchestration):

```bash
npm run build --workspace=apps/az-webhook
npm run start --workspace=apps/az-webhook
```

Smoke checks:

- `GET http://127.0.0.1:8787/health`
- `GET http://127.0.0.1:8787/events?limit=50`

## Expose with Microsoft Dev Tunnels

ADO cannot reach `localhost`. Use Dev Tunnels (same stack as VS Code / Cursor **Ports**).

### Stable URL (usually automatic)

Prefer `npm run webhook` from the repo root — it creates and hosts the named tunnel `az-webhook` when the CLI is available.

Manual equivalent (if you prefer):

```bash
devtunnel user login
devtunnel create az-webhook --allow-anonymous
devtunnel port create az-webhook -p 8787
devtunnel host az-webhook
```

Copy the printed HTTPS URL (port mapped to `8787`). Public edge is always `:443`; it forwards to your fixed local port. Re-hosting the **same named tunnel** keeps the hostname stable.

**Access must be anonymous/public** for this port. Private (Microsoft login) works in a browser but **breaks** Azure DevOps Service Hooks. Protect the endpoint with `ADO_WEBHOOK_SECRET`, not tunnel auth.

### Quick test only (URL may change)

In Cursor/VS Code: **Ports** → forward `8787` → set visibility so anonymous clients can reach it. Ad-hoc hosts often change when the IDE restarts — fine for a Test click, poor for a long-lived subscription.

## Azure DevOps Service Hook

1. Project Settings → **Service hooks** → Create subscription.
2. Service: **Web Hooks**.
3. Trigger: **Pull request created** (optionally filter by repository).
4. URL: exactly `https://<host-from-npm-run-webhook-logs>/hooks/ado`  
   Example: `https://z912gmcd-8787.asse.devtunnels.ms/hooks/ado`  
   (copy the host printed after `Connect via browser:` — include `/hooks/ado`)
5. HTTP headers: add `X-Webhook-Secret` = the same value as `ADO_WEBHOOK_SECRET` in `.env`.
6. **Test** in ADO → expect HTTP 200. You should see a terminal banner, a Windows toast, and a row in `GET /events`.
7. Finish / Save.

If ADO Test fails with 401, the secret header does not match `.env`.  
If Test never reaches you (`events` stays empty), the Service Hook URL is wrong or the tunnel is not hosting.

Events are appended to `apps/az-webhook/.local/events.jsonl` (gitignored). Duplicate notification ids return `200` with `{ "duplicate": true }` and do not toast again.

## Security checklist

- Keep the process bound to `127.0.0.1` (default).
- Use a long random secret; rotate by updating `.env` and the Service Hook header together.
- Prefer a named Dev Tunnel; stop `devtunnel host` when you are not receiving events.
- Never commit `.env` or `.local/`.

## Scripts

```bash
npm run test --workspace=apps/az-webhook
npm run typecheck --workspace=apps/az-webhook
```
