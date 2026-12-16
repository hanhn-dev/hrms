import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PullRequestStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import { listPullRequests, normalizeGitRefName } from '../pull-request-list.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/example',
  project: 'Sample Project',
  token: 'token',
};

const mockGitApi = {
  getPullRequests: vi.fn(),
  getPullRequestsByProject: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getGitApi: vi.fn().mockResolvedValue(mockGitApi),
} as unknown as AzureDevOpsClient;

describe('normalizeGitRefName', () => {
  it('adds refs/heads/ to bare branch names', () => {
    expect(normalizeGitRefName('feature/x')).toBe('refs/heads/feature/x');
    expect(normalizeGitRefName('refs/heads/feature/x')).toBe('refs/heads/feature/x');
  });
});

describe('listPullRequests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists by source branch via project search and maps candidates with hashes', async () => {
    mockGitApi.getPullRequestsByProject.mockResolvedValue([
      {
        pullRequestId: 42,
        title: 'Fix login',
        status: PullRequestStatus.Active,
        sourceRefName: 'refs/heads/feature/login',
        targetRefName: 'refs/heads/main',
        createdBy: { displayName: 'Hanh', id: 'u1' },
        creationDate: '2026-03-01T00:00:00Z',
        lastMergeSourceCommit: { commitId: 'deadbeef' },
        lastMergeTargetCommit: { commitId: 'cafebabe' },
        repository: { id: 'repo-1', name: 'app', project: { name: 'Sample Project' } },
      },
    ]);

    const result = await listPullRequests(mockClient, {
      sourceRefName: 'feature/login',
      status: 'active',
    });

    expect(mockGitApi.getPullRequestsByProject).toHaveBeenCalledWith(
      'Sample Project',
      {
        status: PullRequestStatus.Active,
        sourceRefName: 'refs/heads/feature/login',
      },
      undefined,
      0,
      50,
    );
    expect(result.truncated).toBe(false);
    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({
      pullRequestId: 42,
      sourceBranch: 'refs/heads/feature/login',
      status: 'active',
      hashes: { sourceCommit: 'deadbeef', targetCommit: 'cafebabe' },
    });
  });

  it('uses repository-scoped search when repositoryId is set', async () => {
    mockGitApi.getPullRequests.mockResolvedValue([]);

    await listPullRequests(mockClient, {
      repositoryId: 'repo-1',
      sourceRefName: 'refs/heads/feature/x',
      top: 10,
    });

    expect(mockGitApi.getPullRequests).toHaveBeenCalledWith(
      'repo-1',
      {
        status: PullRequestStatus.Active,
        sourceRefName: 'refs/heads/feature/x',
      },
      'Sample Project',
      undefined,
      0,
      10,
    );
    expect(mockGitApi.getPullRequestsByProject).not.toHaveBeenCalled();
  });
});
