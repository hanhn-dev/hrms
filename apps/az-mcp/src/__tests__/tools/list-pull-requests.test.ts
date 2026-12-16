import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  listPullRequests: vi.fn(),
  AzureDevOpsClient: vi.fn(),
}));

import { listPullRequests } from '@hrms/azure-devops';
import type { AzureDevOpsClient, ListPullRequestsResult } from '@hrms/azure-devops';
import { createListPullRequestsHandler } from '../../tools/list-pull-requests.js';

const mockClient = {} as AzureDevOpsClient;

const mockResult: ListPullRequestsResult = {
  truncated: false,
  results: [
    {
      repositoryId: 'repo-1',
      repositoryName: 'app',
      pullRequestId: 42,
      title: 'Fix login',
      author: 'Hanh',
      authorId: 'u1',
      status: 'active',
      sourceBranch: 'refs/heads/feature/login',
      targetBranch: 'refs/heads/main',
      openedDate: '2026-03-01T00:00:00Z',
      mergedDate: null,
      url: 'https://dev.azure.com/example/Sample/_git/app/pullrequest/42',
      hashes: { mergeCommit: null, sourceCommit: 'deadbeef', targetCommit: 'cafebabe' },
      relatedWorkItemIds: [],
      requestedWorkItemIds: [],
      childWorkItemIds: [],
      affectedByWorkItemIds: [],
    },
  ],
};

describe('az_list_pull_requests tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns serialised PR list for a source branch', async () => {
    vi.mocked(listPullRequests).mockResolvedValue(mockResult);
    const handler = createListPullRequestsHandler(mockClient);
    const result = await handler({ sourceRefName: 'feature/login' });

    expect(result.isError).toBeFalsy();
    expect(listPullRequests).toHaveBeenCalledWith(mockClient, { sourceRefName: 'feature/login' });
    const parsed = JSON.parse(result.content[0]!.text) as ListPullRequestsResult;
    expect(parsed.results[0]?.hashes.sourceCommit).toBe('deadbeef');
  });
});
