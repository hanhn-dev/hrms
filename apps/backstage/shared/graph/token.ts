import "server-only";

import { headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import { auth } from "@/auth";

/**
 * Returns a Microsoft Graph access token for the signed-in Entra user.
 * Triggers the Auth.js jwt callback first so an expired token can refresh.
 * Never expose this value to the browser.
 */
export async function getMicrosoftAccessToken(): Promise<string | null> {
  await auth();
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return null;
  }
  const token = await getToken({
    req: { headers: await headers() },
    secret,
  });
  if (!token || typeof token.accessToken !== "string" || token.accessToken.length === 0) {
    return null;
  }
  if (token.error === "RefreshTokenError") {
    return null;
  }
  return token.accessToken;
}
