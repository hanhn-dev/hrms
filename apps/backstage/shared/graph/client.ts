import "server-only";

import { getMicrosoftAccessToken } from "@/shared/graph/token";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

export class GraphApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GraphApiError";
    this.status = status;
  }
}

export type GraphFetchOptions = {
  readonly path: string;
  readonly searchParams?: URLSearchParams;
  readonly absoluteUrl?: string;
};

export async function graphFetch<T>(options: GraphFetchOptions): Promise<T> {
  const accessToken = await getMicrosoftAccessToken();
  if (!accessToken) {
    throw new GraphApiError(
      401,
      "No Microsoft Graph token. Sign out and sign in again with Entra to grant Mail.Read. Local mock login cannot read Outlook mail.",
    );
  }

  const url =
    options.absoluteUrl ??
    `${GRAPH_BASE}${options.path}${
      options.searchParams && [...options.searchParams.keys()].length > 0
        ? `?${options.searchParams.toString()}`
        : ""
    }`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as {
        error?: { message?: string; code?: string };
      };
      detail = body.error?.message ?? detail;
      if (
        response.status === 401 ||
        response.status === 403 ||
        body.error?.code === "ErrorAccessDenied"
      ) {
        detail =
          "Mail access was denied. Sign out and sign in again to grant Mail.Read, and confirm the Entra app has Microsoft Graph Mail.Read (delegated) with admin consent.";
      }
    } catch {
      // keep statusText
    }
    throw new GraphApiError(response.status, detail);
  }

  return (await response.json()) as T;
}
