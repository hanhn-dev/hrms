import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PullRequestStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import { updatePullRequestReviewers } from '../pull-request-reviewers.js';

vi.mock('../catalog.js', () => ({
  searchIdentities: vi.fn(),
}));

import { searchIdentities } from '../catalog.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/example',
  project: 'Sample Project',
  token: 'token',
};

const mockGitApi = {
  getPullRequestById: vi.fn(),
  getPullRequest: vi.fn(),
  createPullRequestReviewer: vi.fn(),
  getPullRequestReviewers: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getGitApi: vi.fn().mockResolvedValue(mockGitApi),
  getJson: vi.fn(),
} as unknown as AzureDevOpsClient;

describe('updatePullRequestReviewers', () => {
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
    mockGitApi.createPullRequestReviewer.mockResolvedValue({});
    mockGitApi.getPullRequestReviewers.mockResolvedValue([
      { displayName: 'Teja Borra', vote: 0, isRequired: true },
      { displayName: 'Nakeeb Raut', vote: 0, isRequired: false },
    ]);
  });

  it('resolves display names and creates required/optional reviewers', async () => {
    vi.mocked(searchIdentities).mockImplementation(async (_client, query) => {
      if (query === 'Teja Borra') {
        return [{ id: 'id-teja', displayName: 'Teja Borra' }];
      }
      if (query === 'Nakeeb Raut') {
        return [{ id: 'id-nakeeb', displayName: 'Nakeeb Raut' }];
      }
      return [];
    });

    const result = await updatePullRequestReviewers(mockClient, {
      pullRequest: 501,
      reviewers: [
        { displayName: 'Teja Borra', isRequired: true },
        { displayName: 'Nakeeb Raut', isRequired: false },
      ],
    });

    expect(mockGitApi.createPullRequestReviewer).toHaveBeenNthCalledWith(
      1,
      { id: 'id-teja', isRequired: true },
      'repo-guid',
      501,
      'id-teja',
      'Sample Project',
    );
    expect(mockGitApi.createPullRequestReviewer).toHaveBeenNthCalledWith(
      2,
      { id: 'id-nakeeb', isRequired: false },
      'repo-guid',
      501,
      'id-nakeeb',
      'Sample Project',
    );
    expect(result).toEqual({
      pullRequestId: 501,
      reviewers: [
        { displayName: 'Teja Borra', vote: 'no_vote', isRequired: true },
        { displayName: 'Nakeeb Raut', vote: 'no_vote', isRequired: false },
      ],
    });
  });

  it('uses an explicit id without searching identities', async () => {
    await updatePullRequestReviewers(mockClient, {
      pullRequest: 501,
      reviewers: [{ id: 'id-known', isRequired: true }],
    });

    expect(searchIdentities).not.toHaveBeenCalled();
    expect(mockGitApi.createPullRequestReviewer).toHaveBeenCalledWith(
      { id: 'id-known', isRequired: true },
      'repo-guid',
      501,
      'id-known',
      'Sample Project',
    );
  });

  it('rejects ambiguous identity matches', async () => {
    vi.mocked(searchIdentities).mockResolvedValue([
      { id: 'a', displayName: 'Hien Vu' },
      { id: 'b', displayName: 'Hien Vuong' },
    ]);

    await expect(
      updatePullRequestReviewers(mockClient, {
        pullRequest: 501,
        reviewers: [{ displayName: 'Hien', isRequired: false }],
      }),
    ).rejects.toThrow(/Ambiguous reviewer "Hien"/);
  });

  it('rejects an empty reviewer list', async () => {
    await expect(
      updatePullRequestReviewers(mockClient, { pullRequest: 501, reviewers: [] }),
    ).rejects.toThrow('At least one reviewer is required');
  });
});
