/**
 * Auth.js signing secret. No hardcoded fallback — a missing secret must not
 * mint sessions with a known string.
 */
export function resolveAuthSecret(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const secret = env.AUTH_SECRET?.trim();
  return secret || undefined;
}
