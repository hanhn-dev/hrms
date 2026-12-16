import * as azdev from 'azure-devops-node-api';
import type { ICoreApi } from 'azure-devops-node-api/CoreApi.js';
import type { IGitApi } from 'azure-devops-node-api/GitApi.js';
import type { IWorkItemTrackingApi } from 'azure-devops-node-api/WorkItemTrackingApi.js';
import type { IWorkApi } from 'azure-devops-node-api/WorkApi.js';
import type { TeamContext } from 'azure-devops-node-api/interfaces/CoreInterfaces.js';
import type { AzureDevOpsConfig, WorkItemAttachment } from './types.js';

type AttachmentMetadata = Pick<WorkItemAttachment, 'contentType' | 'size'>;

export type WorkItemLookupIssueStatus = 'not_found' | 'inaccessible';

const DEFAULT_TEAM_SUFFIX = ' Team';

/** Bounds REST/socket waits so soft-nav Suspense sections fail instead of hanging forever. */
export const AZURE_DEVOPS_REQUEST_TIMEOUT_MS = 60_000;

/**
 * Rejects if `promise` does not settle within `timeoutMs`.
 * Use around Azure DevOps calls that lack a native AbortSignal.
 */
export function withAzureDevOpsTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = AZURE_DEVOPS_REQUEST_TIMEOUT_MS,
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Azure DevOps request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  });
}

export class AzureDevOpsClient {
  readonly config: AzureDevOpsConfig;
  private _coreApi: ICoreApi | null = null;
  private _gitApi: IGitApi | null = null;
  private _witApi: IWorkItemTrackingApi | null = null;
  private _workApi: IWorkApi | null = null;
  private _connection: azdev.WebApi;

  constructor(config: AzureDevOpsConfig) {
    this.config = config;
    const authHandler = azdev.getPersonalAccessTokenHandler(config.token);
    this._connection = new azdev.WebApi(config.orgUrl, authHandler, {
      socketTimeout: AZURE_DEVOPS_REQUEST_TIMEOUT_MS,
      allowRetries: true,
      maxRetries: 2,
    });
  }

  async getWorkItemTrackingApi(): Promise<IWorkItemTrackingApi> {
    if (this._witApi === null) {
      this._witApi = await withAzureDevOpsTimeout(this._connection.getWorkItemTrackingApi());
    }
    return this._witApi;
  }

  async getGitApi(): Promise<IGitApi> {
    if (this._gitApi === null) {
      this._gitApi = await withAzureDevOpsTimeout(this._connection.getGitApi());
    }

    return this._gitApi;
  }

  async getCoreApi(): Promise<ICoreApi> {
    if (this._coreApi === null) {
      this._coreApi = await withAzureDevOpsTimeout(this._connection.getCoreApi());
    }

    return this._coreApi;
  }

  async getWorkApi(): Promise<IWorkApi> {
    if (this._workApi === null) {
      this._workApi = await withAzureDevOpsTimeout(this._connection.getWorkApi());
    }

    return this._workApi;
  }

  /**
   * Azure DevOps Team Iterations (sprints) are scoped to a project + team,
   * not just a project. When no team is configured explicitly, fall back to
   * the default team Azure DevOps creates for every project ("<Project> Team").
   */
  get teamContext(): TeamContext {
    const team = this.config.team?.trim();
    return {
      project: this.config.project,
      team: team && team.length > 0 ? team : `${this.config.project}${DEFAULT_TEAM_SUFFIX}`,
    };
  }

  async getAttachmentMetadata(url: string): Promise<AttachmentMetadata> {
    const headMetadata = await this.fetchAttachmentMetadata(url, 'HEAD');
    if (headMetadata.contentType !== null || headMetadata.size !== null) {
      return headMetadata;
    }

    return this.fetchAttachmentMetadata(url, 'GET');
  }

  async getAttachmentContent(url: string): Promise<Buffer> {
    const attachmentReference = parseAttachmentReference(url);
    if (attachmentReference === null) {
      throw new Error(`Invalid Azure DevOps attachment URL: ${url}`);
    }

    const witApi = await this.getWorkItemTrackingApi();
    const contentStream = await withAzureDevOpsTimeout(
      witApi.getAttachmentContent(
        attachmentReference.id,
        attachmentReference.fileName ?? undefined,
        this.config.project,
      ),
    );

    return withAzureDevOpsTimeout(streamToBuffer(contentStream));
  }

  async getJson(url: string): Promise<{ data: unknown; headers: Headers }> {
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(AZURE_DEVOPS_REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${Buffer.from(`:${this.config.token}`).toString('base64')}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Azure DevOps request failed (${response.status})`);
    }

    return {
      data: (await response.json()) as unknown,
      headers: response.headers,
    };
  }

  async postJson(url: string, body: unknown): Promise<unknown> {
    return this.sendJson('POST', url, body);
  }

  async patchJson(url: string, body: unknown): Promise<unknown> {
    return this.sendJson('PATCH', url, body);
  }

  async deleteJson(url: string): Promise<void> {
    const response = await fetch(url, {
      method: 'DELETE',
      signal: AbortSignal.timeout(AZURE_DEVOPS_REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${Buffer.from(`:${this.config.token}`).toString('base64')}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Azure DevOps request failed (${response.status})`);
    }
  }

  private async sendJson(
    method: 'POST' | 'PATCH',
    url: string,
    body: unknown,
  ): Promise<unknown> {
    const response = await fetch(url, {
      method,
      signal: AbortSignal.timeout(AZURE_DEVOPS_REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${Buffer.from(`:${this.config.token}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`Azure DevOps request failed (${response.status})`);
    }

    return response.json() as Promise<unknown>;
  }

  private async fetchAttachmentMetadata(
    url: string,
    method: 'GET' | 'HEAD',
  ): Promise<AttachmentMetadata> {
    try {
      const response = await fetch(url, {
        method,
        signal: AbortSignal.timeout(AZURE_DEVOPS_REQUEST_TIMEOUT_MS),
        headers: {
          Authorization: `Basic ${Buffer.from(`:${this.config.token}`).toString('base64')}`,
        },
      });

      if (!response.ok) {
        return { contentType: null, size: null };
      }

      if (method === 'GET') {
        await response.body?.cancel();
      }

      return {
        contentType: normalizeContentType(response.headers.get('content-type')),
        size: normalizeSize(response.headers.get('content-length')),
      };
    } catch {
      return { contentType: null, size: null };
    }
  }
}

function normalizeContentType(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue.length > 0 ? normalizedValue : null;
}

function normalizeSize(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  const parsedValue = Number.parseInt(value, 10);
  return Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : null;
}

export function getAzureDevOpsErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function classifyWorkItemLookupError(error: unknown): WorkItemLookupIssueStatus {
  const normalizedMessage = getAzureDevOpsErrorMessage(error).toLowerCase();

  if (/(access denied|forbidden|permission|not authorized|unauthorized|\b401\b|\b403\b)/.test(normalizedMessage)) {
    return 'inaccessible';
  }

  return 'not_found';
}

export function classifyPullRequestLookupError(error: unknown): WorkItemLookupIssueStatus {
  const normalizedMessage = getAzureDevOpsErrorMessage(error).toLowerCase();

  if (/(access denied|forbidden|permission|not authorized|unauthorized|repository does not exist|\b401\b|\b403\b)/.test(normalizedMessage)) {
    return 'inaccessible';
  }

  return 'not_found';
}

function parseAttachmentReference(url: string): { id: string; fileName: string | null } | null {
  try {
    const parsedUrl = new URL(url);
    const pathnameSegments = parsedUrl.pathname.split('/').filter(Boolean);
    const id = pathnameSegments[pathnameSegments.length - 1];
    if (!id) {
      return null;
    }

    return {
      id: decodeURIComponent(id),
      fileName: parsedUrl.searchParams.get('fileName'),
    };
  } catch {
    return null;
  }
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    if (Buffer.isBuffer(chunk)) {
      chunks.push(chunk);
      continue;
    }

    if (ArrayBuffer.isView(chunk)) {
      chunks.push(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      continue;
    }

    chunks.push(Buffer.from(String(chunk)));
  }

  return Buffer.concat(chunks);
}
