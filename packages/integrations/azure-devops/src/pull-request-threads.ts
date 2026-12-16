import { CommentThreadStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import { classifyPullRequestLookupError, getAzureDevOpsErrorMessage, type AzureDevOpsClient } from './client.js';
import { parsePullRequestReference, resolvePullRequest } from './pull-request-detail.js';
import type {
  CreatePullRequestThreadRequest,
  CreatePullRequestThreadResponse,
  PullRequestThread,
  PullRequestThreadStatusOption,
  PullRequestThreadsRequest,
  PullRequestThreadsResponse,
  ReplyToPullRequestThreadRequest,
  ReplyToPullRequestThreadResponse,
  UpdatePullRequestThreadStatusRequest,
  UpdatePullRequestThreadStatusResponse,
} from './types.js';
import { PULL_REQUEST_THREAD_STATUS_OPTIONS } from './types.js';

const THREAD_STATUS_NAMES: Record<number, string> = {
  [CommentThreadStatus.Unknown]: 'unknown',
  [CommentThreadStatus.Active]: 'active',
  [CommentThreadStatus.Fixed]: 'fixed',
  [CommentThreadStatus.WontFix]: 'wontfix',
  [CommentThreadStatus.Closed]: 'closed',
  [CommentThreadStatus.ByDesign]: 'bydesign',
  [CommentThreadStatus.Pending]: 'pending',
};

const THREAD_STATUS_ENUM: Record<PullRequestThreadStatusOption, CommentThreadStatus> = {
  active: CommentThreadStatus.Active,
  fixed: CommentThreadStatus.Fixed,
  wontfix: CommentThreadStatus.WontFix,
  closed: CommentThreadStatus.Closed,
  bydesign: CommentThreadStatus.ByDesign,
  pending: CommentThreadStatus.Pending,
};

function normalizeThreadStatus(status: CommentThreadStatus | undefined): string {
  if (status === undefined) {
    return 'unknown';
  }

  return THREAD_STATUS_NAMES[status] ?? 'unknown';
}

function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

function getHeadCommitId(pullRequest: { lastMergeSourceCommit?: { commitId?: string } }): string | null {
  const commitId = pullRequest.lastMergeSourceCommit?.commitId;
  if (typeof commitId === 'string' && commitId.trim().length > 0) {
    return commitId.trim();
  }
  return null;
}

function parseThreadStatus(status: string): PullRequestThreadStatusOption {
  const normalized = status.trim().toLowerCase();
  if ((PULL_REQUEST_THREAD_STATUS_OPTIONS as readonly string[]).includes(normalized)) {
    return normalized as PullRequestThreadStatusOption;
  }
  throw new Error(
    `Unsupported pull request thread status: ${status}. Expected one of: ${PULL_REQUEST_THREAD_STATUS_OPTIONS.join(', ')}`,
  );
}

export async function listPullRequestThreads(
  client: AzureDevOpsClient,
  request: PullRequestThreadsRequest,
): Promise<PullRequestThreadsResponse> {
  const reference = parsePullRequestReference(request.pullRequest);
  const { pullRequest, projectId, repositoryId } = await resolvePullRequest(client, reference);
  const pullRequestId = pullRequest.pullRequestId ?? reference.pullRequestId;
  const statusFilter = (request.status ?? 'active').trim().toLowerCase();
  const gitApi = await client.getGitApi();

  try {
    const rawThreads = await gitApi.getThreads(repositoryId, pullRequestId, projectId);
    const threads: PullRequestThread[] = (rawThreads ?? [])
      .filter((thread) => thread.isDeleted !== true)
      .map((thread) => {
        const status = normalizeThreadStatus(thread.status);
        const filePath =
          typeof thread.threadContext?.filePath === 'string' && thread.threadContext.filePath.trim().length > 0
            ? thread.threadContext.filePath
            : null;
        const line = thread.threadContext?.rightFileStart?.line ?? thread.threadContext?.leftFileStart?.line ?? null;

        return {
          threadId: thread.id ?? 0,
          status,
          filePath,
          line: typeof line === 'number' ? line : null,
          comments: (thread.comments ?? [])
            .filter((comment) => comment.isDeleted !== true && typeof comment.id === 'number')
            .map((comment) => ({
              id: comment.id!,
              author: comment.author?.displayName ?? null,
              content: typeof comment.content === 'string' ? comment.content : '',
              publishedDate: toIsoDate(comment.publishedDate),
            })),
        };
      })
      .filter((thread) => thread.threadId > 0 && thread.status === statusFilter);

    return {
      pullRequestId,
      threads,
    };
  } catch (error) {
    const status = classifyPullRequestLookupError(error);
    if (status === 'inaccessible') {
      throw new Error(`Pull request ${pullRequestId} is inaccessible`);
    }
    throw new Error(`Azure DevOps pull request API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

function normalizeFilePath(filePath: string): string {
  const trimmed = filePath.trim();
  if (trimmed.length === 0) {
    throw new Error('filePath must be a non-empty path when provided');
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export async function createPullRequestThread(
  client: AzureDevOpsClient,
  request: CreatePullRequestThreadRequest,
): Promise<CreatePullRequestThreadResponse> {
  const content = request.content.trim();
  if (content.length === 0) {
    throw new Error('Comment content is required');
  }

  const hasFilePath = typeof request.filePath === 'string' && request.filePath.trim().length > 0;
  const hasLine = request.line !== undefined && request.line !== null;

  if (hasLine && !hasFilePath) {
    throw new Error('filePath is required when line is provided');
  }
  if (hasFilePath && !hasLine) {
    throw new Error('line is required when filePath is provided');
  }
  if (hasLine && (!Number.isInteger(request.line) || (request.line as number) <= 0)) {
    throw new Error('line must be a positive integer');
  }

  const statusOption = parseThreadStatus(request.status ?? 'active');
  const filePath = hasFilePath ? normalizeFilePath(request.filePath as string) : null;
  const line = hasLine ? (request.line as number) : null;

  const reference = parsePullRequestReference(request.pullRequest);
  const { pullRequest, projectId, repositoryId } = await resolvePullRequest(client, reference);
  const pullRequestId = pullRequest.pullRequestId ?? reference.pullRequestId;
  const gitApi = await client.getGitApi();

  const threadPayload: {
    comments: Array<{ content: string; commentType?: number }>;
    status: CommentThreadStatus;
    threadContext?: {
      filePath: string;
      rightFileStart: { line: number; offset: number };
      rightFileEnd: { line: number; offset: number };
    };
  } = {
    comments: [{ content, commentType: 1 }],
    status: THREAD_STATUS_ENUM[statusOption],
  };

  if (filePath !== null && line !== null) {
    threadPayload.threadContext = {
      filePath,
      rightFileStart: { line, offset: 1 },
      rightFileEnd: { line, offset: 1 },
    };
  }

  try {
    const created = await gitApi.createThread(threadPayload, repositoryId, pullRequestId, projectId);
    const threadId = created.id;
    if (typeof threadId !== 'number' || threadId <= 0) {
      throw new Error('Azure DevOps createThread did not return a thread id');
    }

    const firstComment = (created.comments ?? []).find(
      (comment) => comment.isDeleted !== true && typeof comment.id === 'number',
    );
    if (!firstComment || typeof firstComment.id !== 'number') {
      throw new Error(`Azure DevOps createThread did not return a comment id for thread ${threadId}`);
    }

    const contextPath =
      typeof created.threadContext?.filePath === 'string' && created.threadContext.filePath.trim().length > 0
        ? created.threadContext.filePath
        : filePath;
    const contextLine =
      created.threadContext?.rightFileStart?.line ?? created.threadContext?.leftFileStart?.line ?? line;

    return {
      pullRequestId,
      threadId,
      status: normalizeThreadStatus(created.status ?? THREAD_STATUS_ENUM[statusOption]),
      comment: {
        id: firstComment.id,
        content: typeof firstComment.content === 'string' ? firstComment.content : content,
      },
      filePath: contextPath,
      line: typeof contextLine === 'number' ? contextLine : null,
      headCommitId: getHeadCommitId(pullRequest),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('did not return a thread id') ||
        error.message.includes('did not return a comment id'))
    ) {
      throw error;
    }
    const status = classifyPullRequestLookupError(error);
    if (status === 'inaccessible') {
      throw new Error(`Pull request ${pullRequestId} is inaccessible`);
    }
    throw new Error(`Azure DevOps pull request API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

export async function replyToPullRequestThread(
  client: AzureDevOpsClient,
  request: ReplyToPullRequestThreadRequest,
): Promise<ReplyToPullRequestThreadResponse> {
  const content = request.content.trim();
  if (content.length === 0) {
    throw new Error('Reply content is required');
  }
  if (!Number.isInteger(request.threadId) || request.threadId <= 0) {
    throw new Error('threadId must be a positive integer');
  }

  const reference = parsePullRequestReference(request.pullRequest);
  const { pullRequest, projectId, repositoryId } = await resolvePullRequest(client, reference);
  const pullRequestId = pullRequest.pullRequestId ?? reference.pullRequestId;
  const gitApi = await client.getGitApi();

  try {
    const created = await gitApi.createComment(
      { content },
      repositoryId,
      pullRequestId,
      request.threadId,
      projectId,
    );
    if (typeof created.id !== 'number') {
      throw new Error(`Azure DevOps createComment did not return a comment id for thread ${request.threadId}`);
    }

    const thread = await gitApi.getPullRequestThread(repositoryId, pullRequestId, request.threadId, projectId);
    return {
      pullRequestId,
      threadId: request.threadId,
      status: normalizeThreadStatus(thread?.status),
      reply: {
        id: created.id,
        content: typeof created.content === 'string' ? created.content : content,
      },
      headCommitId: getHeadCommitId(pullRequest),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('did not return a comment id')) {
      throw error;
    }
    const status = classifyPullRequestLookupError(error);
    if (status === 'inaccessible') {
      throw new Error(`Pull request ${pullRequestId} is inaccessible`);
    }
    throw new Error(`Azure DevOps pull request API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}

export async function updatePullRequestThreadStatus(
  client: AzureDevOpsClient,
  request: UpdatePullRequestThreadStatusRequest,
): Promise<UpdatePullRequestThreadStatusResponse> {
  if (!Number.isInteger(request.threadId) || request.threadId <= 0) {
    throw new Error('threadId must be a positive integer');
  }

  const statusOption = parseThreadStatus(request.status);
  const reference = parsePullRequestReference(request.pullRequest);
  const { pullRequest, projectId, repositoryId } = await resolvePullRequest(client, reference);
  const pullRequestId = pullRequest.pullRequestId ?? reference.pullRequestId;
  const gitApi = await client.getGitApi();

  try {
    const updated = await gitApi.updateThread(
      { status: THREAD_STATUS_ENUM[statusOption] },
      repositoryId,
      pullRequestId,
      request.threadId,
      projectId,
    );
    return {
      pullRequestId,
      threadId: request.threadId,
      status: normalizeThreadStatus(updated?.status ?? THREAD_STATUS_ENUM[statusOption]),
      headCommitId: getHeadCommitId(pullRequest),
    };
  } catch (error) {
    const status = classifyPullRequestLookupError(error);
    if (status === 'inaccessible') {
      throw new Error(`Pull request ${pullRequestId} is inaccessible`);
    }
    throw new Error(`Azure DevOps pull request API error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}
