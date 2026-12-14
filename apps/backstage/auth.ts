import NextAuth, { type NextAuthResult } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import type { Provider } from "next-auth/providers";
import type { JWT } from "next-auth/jwt";
import { ADMIN_ROLE, rolesFromDevEnv } from "@/shared/auth/access";
import { resolveAuthSecret } from "@/shared/auth/secret";

export { resolveAuthSecret };

const GRAPH_SCOPES =
  "openid profile email offline_access User.Read Mail.Read";

export function isEntraConfigured(): boolean {
  return Boolean(
    process.env.AUTH_MICROSOFT_ENTRA_ID_ID &&
      process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET &&
      process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
  );
}

export function isDevAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.BACKSTAGE_DEV_AUTH === "1"
  );
}

/** Docs and operator sign-in: Entra or the local Backstage dev mock. */
export function isAuthConfigured(): boolean {
  return (
    Boolean(resolveAuthSecret()) &&
    (isEntraConfigured() || isDevAuthEnabled())
  );
}

export function getAuthProviders(): Array<"microsoft-entra-id" | "dev"> {
  const providers: Array<"microsoft-entra-id" | "dev"> = [];
  if (isEntraConfigured()) providers.push("microsoft-entra-id");
  if (isDevAuthEnabled()) providers.push("dev");
  return providers;
}

function decodeJwtPayload(idToken: string): Record<string, unknown> {
  const part = idToken.split(".")[1];
  if (!part) return {};
  const json = Buffer.from(
    part.replace(/-/g, "+").replace(/_/g, "/"),
    "base64",
  ).toString("utf8");
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function rolesFromUnknown(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((role): role is string => typeof role === "string");
  }
  if (typeof value === "string" && value.length > 0) return [value];
  return [];
}

function entraTokenUrl(): string {
  const issuer = process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER ?? "";
  const base = issuer.replace(/\/v2\.0\/?$/, "");
  return `${base}/oauth2/v2.0/token`;
}

async function refreshMicrosoftAccessToken(token: JWT): Promise<JWT> {
  if (!token.refreshToken) {
    return { ...token, error: "RefreshTokenError" };
  }
  try {
    const response = await fetch(entraTokenUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.AUTH_MICROSOFT_ENTRA_ID_ID ?? "",
        client_secret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET ?? "",
        grant_type: "refresh_token",
        refresh_token: token.refreshToken,
        scope: GRAPH_SCOPES,
      }),
    });
    const payload = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!response.ok || !payload.access_token || !payload.expires_in) {
      return { ...token, error: "RefreshTokenError" };
    }
    return {
      ...token,
      accessToken: payload.access_token,
      expiresAt: Math.floor(Date.now() / 1000 + payload.expires_in),
      refreshToken: payload.refresh_token ?? token.refreshToken,
      error: undefined,
    };
  } catch {
    return { ...token, error: "RefreshTokenError" };
  }
}

function buildProviders(): Provider[] {
  const providers: Provider[] = [];
  if (isEntraConfigured()) {
    providers.push(
      MicrosoftEntraID({
        clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
        clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
        issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
        authorization: {
          params: {
            scope: GRAPH_SCOPES,
          },
        },
      }),
    );
  }
  if (isDevAuthEnabled()) {
    providers.push(
      Credentials({
        id: "dev",
        name: "Local development",
        credentials: {
          continue: { label: "Continue", type: "hidden" },
        },
        authorize: () => ({
          id: "dev-user",
          name: process.env.BACKSTAGE_DEV_NAME ?? "Local contributor",
          email: "dev@localhost",
          oid: "dev-oid",
          roles: rolesFromDevEnv(),
        }),
      }),
    );
  }
  return providers;
}

const nextAuth: NextAuthResult = NextAuth({
  secret: resolveAuthSecret(),
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: buildProviders(),
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        token.oid = user.oid ?? user.id;
        token.roles = user.roles ?? [];
      }
      if (account?.id_token) {
        const payload = decodeJwtPayload(account.id_token);
        const roles = rolesFromUnknown(payload.roles);
        if (roles.length > 0) token.roles = roles;
        if (typeof payload.oid === "string") token.oid = payload.oid;
      }
      if (account?.access_token) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token ?? token.refreshToken;
        token.expiresAt =
          account.expires_at ??
          Math.floor(Date.now() / 1000 + Number(account.expires_in ?? 3600));
        token.error = undefined;
        return token;
      }
      if (
        token.expiresAt &&
        Date.now() < token.expiresAt * 1000 - 60_000
      ) {
        return token;
      }
      if (token.refreshToken) {
        return refreshMicrosoftAccessToken(token);
      }
      return token;
    },
    session({ session, token }) {
      const roles = Array.isArray(token.roles) ? token.roles : [];
      session.user.oid = String(token.oid ?? token.sub ?? "");
      session.user.roles = roles;
      session.user.isAdmin = roles.includes(ADMIN_ROLE);
      if (token.error) {
        session.error = token.error;
      }
      return session;
    },
  },
});

export const handlers: NextAuthResult["handlers"] = nextAuth.handlers;
export const auth: NextAuthResult["auth"] = nextAuth.auth;
export const signIn: NextAuthResult["signIn"] = nextAuth.signIn;
export const signOut: NextAuthResult["signOut"] = nextAuth.signOut;
