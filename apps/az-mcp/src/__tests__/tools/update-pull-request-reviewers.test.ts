import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AzureDevOpsClient, UpdatePullRequestReviewersResult } from '@hrms/azure-devops';

vi.mock('@hrms/azure-devops', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@hrms/azure-devops')>();
  return {
    ...actual,
    updatePullRequestReviewers: vi.fn(),
  };
});

import { updatePullRequestReviewers } from '@hrms/azure-devops';
import { createUpdatePullRequestReviewersHandler } from '../../tools/update-pull-request-reviewers.js';

const receipt: UpdatePullRequestReviewersResult = {
  pullRequestId: 501,
  reviewers: [{ displayName: 'Teja Borra', vote: 'no_vote', isRequired: true }],
};

describe('createUpdatePullRequestReviewersHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the reviewer receipt as JSON', async () => {
    vi.mocked(updatePullRequestReviewers).mockResolvedValue(receipt);
    const handler = createUpdatePullRequestReviewersHandler({} as AzureDevOpsClient);
    const result = await handler({
      pullRequest: 501,
      reviewers: [{ displayName: 'Teja Borra', isRequired: true }],
    });

    expect(result.isError).toBeUndefined();
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual(receipt);
  });

  it('returns isError when updatePullRequestReviewers throws', async () => {
    vi.mocked(updatePullRequestReviewers).mockRejectedValue(new Error('Ambiguous reviewer'));
    const handler = createUpdatePullRequestReviewersHandler({} as AzureDevOpsClient);
    const result = await handler({
      pullRequest: 501,
      reviewers: [{ displayName: 'Hien', isRequired: false }],
    });

    expect(result.isError).toBe(true);
    expect((result.content[0] as { text: string }).text).toBe('Ambiguous reviewer');
  });
});
