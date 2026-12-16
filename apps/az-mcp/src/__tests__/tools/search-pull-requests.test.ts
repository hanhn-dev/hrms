import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  searchPullRequests: vi.fn(),
  emptyPullRequestSearchCriteria: vi.fn(() => ({
    workItemIds: '',
    areaPaths: [],
    types: [],
    states: [],
    iterationPaths: [],
    assignees: [],
    tags: '',
    titleContains: '',
    dateField: 'opened' as const,
    dateFrom: null,
    dateTo: null,
    authorIds: [],
    statuses: [],
  })),
  AzureDevOpsClient: vi.fn(),
}));

import { searchPullRequests } from '@hrms/azure-devops';
import type { AzureDevOpsClient, PullRequestSearchResult } from '@hrms/azure-devops';
import { createSearchPullRequestsHandler } from '../../tools/search-pull-requests.js';

const mockClient = {} as AzureDevOpsClient;

const mockResult: PullRequestSearchResult = {
  results: [],
  issues: [],
  truncated: false,
};

describe('az_search_pull_requests tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(searchPullRequests).mockResolvedValue(mockResult);
  });

  it('searches with statuses and skip', async () => {
    const handler = createSearchPullRequestsHandler(mockClient);
    const result = await handler({ statuses: ['active'], skip: 0 });

    expect(result.isError).toBeFalsy();
    expect(searchPullRequests).toHaveBeenCalledWith(
      mockClient,
      expect.objectContaining({ statuses: ['active'] }),
      0,
    );
  });
});
