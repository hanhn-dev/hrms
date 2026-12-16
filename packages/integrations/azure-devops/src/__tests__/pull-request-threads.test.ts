import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommentThreadStatus, PullRequestStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import {
  createPullRequestThread,
  listPullRequestThreads,
  replyToPullRequestThread,
  updatePullRequestThreadStatus,
} from '../pull-request-threads.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/example',
  project: 'Sample Project',
  token: 'token',
};

const mockGitApi = {
  getPullRequestById: vi.fn(),
  getPullRequest: vi.fn(),
  getThreads: vi.fn(),
  createThread: vi.fn(),
  createComment: vi.fn(),
  getPullRequestThread: vi.fn(),
  updateThread: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getGitApi: vi.fn().mockResolvedValue(mockGitApi),
} as unknown as AzureDevOpsClient;

describe('listPullRequestThreads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGitApi.getPullRequestById.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.getPullRequest.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
  });

  it('returns active threads with file and line anchors and omits deleted threads', async () => {
    mockGitApi.getThreads.mockResolvedValue([
      {
        id: 11,
        status: CommentThreadStatus.Active,
        isDeleted: false,
        threadContext: {
          filePath: '/src/login.ts',
          rightFileStart: { line: 12, offset: 1 },
        },
        comments: [
          {
            id: 1,
            content: 'Please null-check',
            author: { displayName: 'Bob' },
            publishedDate: '2026-08-20T10:00:00Z',
            isDeleted: false,
          },
        ],
      },
      {
        id: 12,
        status: CommentThreadStatus.Fixed,
        isDeleted: false,
        threadContext: { filePath: '/src/other.ts', rightFileStart: { line: 3 } },
        comments: [{ id: 2, content: 'done', isDeleted: false }],
      },
      {
        id: 13,
        status: CommentThreadStatus.Active,
        isDeleted: true,
        comments: [],
      },
    ]);

    const result = await listPullRequestThreads(mockClient, { pullRequest: 501 });

    expect(result.pullRequestId).toBe(501);
    expect(result.threads).toHaveLength(1);
    expect(result.threads[0]).toMatchObject({
      threadId: 11,
      status: 'active',
      filePath: '/src/login.ts',
      line: 12,
    });
    expect(result.threads[0]?.comments[0]).toMatchObject({
      id: 1,
      author: 'Bob',
      content: 'Please null-check',
    });
  });
});

describe('createPullRequestThread', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGitApi.getPullRequestById.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.getPullRequest.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
  });

  it('creates an inline thread with file and line', async () => {
    mockGitApi.createThread.mockResolvedValue({
      id: 42,
      status: CommentThreadStatus.Active,
      threadContext: {
        filePath: '/src/login.ts',
        rightFileStart: { line: 12, offset: 1 },
      },
      comments: [{ id: 99, content: 'Please null-check', isDeleted: false }],
    });

    const result = await createPullRequestThread(mockClient, {
      pullRequest: 501,
      content: 'Please null-check',
      filePath: 'src/login.ts',
      line: 12,
    });

    expect(mockGitApi.createThread).toHaveBeenCalledWith(
      {
        comments: [{ content: 'Please null-check', commentType: 1 }],
        status: CommentThreadStatus.Active,
        threadContext: {
          filePath: '/src/login.ts',
          rightFileStart: { line: 12, offset: 1 },
          rightFileEnd: { line: 12, offset: 1 },
        },
      },
      'repo-guid',
      501,
      'Sample Project',
    );
    expect(result).toEqual({
      pullRequestId: 501,
      threadId: 42,
      status: 'active',
      comment: { id: 99, content: 'Please null-check' },
      filePath: '/src/login.ts',
      line: 12,
      headCommitId: 'abc123',
    });
  });

  it('creates a general discussion thread without file/line', async () => {
    mockGitApi.createThread.mockResolvedValue({
      id: 43,
      status: CommentThreadStatus.Active,
      comments: [{ id: 100, content: 'Overall LGTM with nits', isDeleted: false }],
    });

    const result = await createPullRequestThread(mockClient, {
      pullRequest: 501,
      content: 'Overall LGTM with nits',
    });

    expect(mockGitApi.createThread).toHaveBeenCalledWith(
      {
        comments: [{ content: 'Overall LGTM with nits', commentType: 1 }],
        status: CommentThreadStatus.Active,
      },
      'repo-guid',
      501,
      'Sample Project',
    );
    expect(result.filePath).toBeNull();
    expect(result.line).toBeNull();
    expect(result.threadId).toBe(43);
  });

  it('rejects empty content', async () => {
    await expect(
      createPullRequestThread(mockClient, { pullRequest: 501, content: '  ' }),
    ).rejects.toThrow('Comment content is required');
  });

  it('rejects line without filePath', async () => {
    await expect(
      createPullRequestThread(mockClient, { pullRequest: 501, content: 'x', line: 3 }),
    ).rejects.toThrow('filePath is required when line is provided');
  });

  it('rejects filePath without line', async () => {
    await expect(
      createPullRequestThread(mockClient, {
        pullRequest: 501,
        content: 'x',
        filePath: '/src/a.ts',
      }),
    ).rejects.toThrow('line is required when filePath is provided');
  });
});

describe('replyToPullRequestThread', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGitApi.getPullRequestById.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.getPullRequest.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.createComment.mockResolvedValue({ id: 77, content: 'Fixed: null check' });
    mockGitApi.getPullRequestThread.mockResolvedValue({
      id: 11,
      status: CommentThreadStatus.Active,
    });
  });

  it('posts a reply and returns a receipt with headCommitId', async () => {
    const result = await replyToPullRequestThread(mockClient, {
      pullRequest: 501,
      threadId: 11,
      content: 'Fixed: null check',
    });

    expect(mockGitApi.createComment).toHaveBeenCalledWith(
      { content: 'Fixed: null check' },
      'repo-guid',
      501,
      11,
      'Sample Project',
    );
    expect(result).toEqual({
      pullRequestId: 501,
      threadId: 11,
      status: 'active',
      reply: { id: 77, content: 'Fixed: null check' },
      headCommitId: 'abc123',
    });
  });

  it('rejects empty content', async () => {
    await expect(
      replyToPullRequestThread(mockClient, { pullRequest: 501, threadId: 11, content: '  ' }),
    ).rejects.toThrow('Reply content is required');
  });
});

describe('updatePullRequestThreadStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGitApi.getPullRequestById.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.getPullRequest.mockResolvedValue({
      pullRequestId: 501,
      status: PullRequestStatus.Active,
      lastMergeSourceCommit: { commitId: 'abc123' },
      repository: { id: 'repo-guid', name: 'app', project: { name: 'Sample Project' } },
    });
    mockGitApi.updateThread.mockResolvedValue({
      id: 11,
      status: CommentThreadStatus.Fixed,
    });
  });

  it('updates thread status to fixed and returns a receipt', async () => {
    const result = await updatePullRequestThreadStatus(mockClient, {
      pullRequest: 501,
      threadId: 11,
      status: 'fixed',
    });

    expect(mockGitApi.updateThread).toHaveBeenCalledWith(
      { status: CommentThreadStatus.Fixed },
      'repo-guid',
      501,
      11,
      'Sample Project',
    );
    expect(result).toEqual({
      pullRequestId: 501,
      threadId: 11,
      status: 'fixed',
      headCommitId: 'abc123',
    });
  });

  it('rejects unsupported status', async () => {
    await expect(
      updatePullRequestThreadStatus(mockClient, {
        pullRequest: 501,
        threadId: 11,
        status: 'nope' as 'fixed',
      }),
    ).rejects.toThrow('Unsupported pull request thread status');
  });
});
