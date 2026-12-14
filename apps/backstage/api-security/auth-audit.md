# Backstage Auth Audit

Measured against `AGENTS.md` and `.cursor/rules/troubleshooter.mdc` (Entra / Auth.js roles, `proxy` gate, write flags). Not classic HRMS SystemModel JWT and not Express `p-api-jwt`.

## Tech stack

- Framework: Next.js 16 App Router
- Auth: Auth.js / `next-auth` v5 + Microsoft Entra ID (optional local Credentials mock)
- Edge gate: `proxy.ts` wraps `auth()` → `decideAccess()` in `shared/auth/access.ts`
- Defense in depth: `requireFeature` / `requireApiFeature` / Troubleshooter write gates

## Path classification (summary)

| Class | Paths | Requirement |
|-------|-------|-------------|
| Public | `/login`, `/forbidden`, `/api/auth/*`, `/api/session` | None |
| Session | `/`, `/docs*`, `/wiki*`, `/charts`, most guide/docs APIs | Any signed-in user |
| Employers | `/employers`, `/api/console/search` | `Backstage.Employers` or Admin |
| Dbs | `/dbs` | `Backstage.Dbs` or Admin |
| Azure | `/azure`, `/api/azure/*` | `Backstage.Azure` or Admin |
| Outlook | `/outlook`, `/api/outlook/*` | `Backstage.Outlook` or Admin |
| Guides admin | proposal list / approve / reject | `Backstage.Admin` |

Non-production bypasses (`BACKSTAGE_AUTH_DISABLED`, `BACKSTAGE_DEV_AUTH`) are ignored when `NODE_ENV === "production"`.

## Gaps fixed in this pass

| Gap | Fix |
|-----|-----|
| Known fallback `AUTH_SECRET` (`backstage-unconfigured`) | Fail closed: no hardcoded secret; `resolveAuthSecret()` returns only a real env value |
| `troubleshooter-env` cookie missing `secure` in production | Set `secure: true` when `NODE_ENV === "production"` |
| `setTroubleshooterEnvironment` had no session check | Require signed-in gate user (auth-disabled mode still uses synthetic admin) |
| `/api/guides/doc-state` relied only on proxy + soft `currentGateUser` | Use `requireUser()` for a 401 when unauthenticated |

## Report-only (no code change)

| Item | Notes |
|------|--------|
| Docs/wiki for any signed-in tenant user | Intentional per AGENTS.md |
| `/api/inspector` any signed-in user | Path-constrained; tightening is a product decision |
| Azure disk/ADO writes | Role-gated only; not under Troubleshooter HMAC write gate |
| DBS SELECT “root-admin only” in troubleshooter.mdc vs `Backstage.Dbs` in code | Doc/code drift; left code as-is pending product confirmation |
| Graph access/refresh tokens on JWT; `trustHost: true` | Acceptable behind correct hosting and a strong `AUTH_SECRET` |

## Dependency notes (this pass)

Same-major bumps in `apps/backstage` (e.g. Next 16.5.x, antd 6.7.x, vitest 4.1.12 for mocker CVEs). `next-auth` remains `5.0.0-beta.32` (current Auth.js beta tag). Mermaid stays on 11.x; KaTeX fixes that require Mermaid 12+ were deferred as a major upgrade. Transitive issues in Prisma/Azure MSAL/`@hrms/*` packages are outside direct Backstage declare range and need those packages bumped separately.
