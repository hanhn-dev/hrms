import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      oid: string;
      roles: string[];
      isAdmin: boolean;
    } & DefaultSession["user"];
    /** Set when the Microsoft access token could not be refreshed. */
    error?: "RefreshTokenError";
  }

  interface User {
    oid?: string;
    roles?: string[];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    oid?: string;
    roles?: string[];
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: number;
    error?: "RefreshTokenError";
  }
}
