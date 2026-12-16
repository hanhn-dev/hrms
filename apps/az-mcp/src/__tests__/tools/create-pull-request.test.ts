import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AzureDevOpsClient, CreatePullRequestResult } from '@hrms/azure-devops';

vi.mock('@hrms/azure-devops', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@hrms/azure-devops')>();
  return {
    ...actual,
    createPullRequest: vi.fn(),
  };
});

import { createPullRequest } from '@hrms/azure-devops';
import { createCreatePullRequestHandler } from '../../tools/create-pull-request.js';

const receipt: CreatePullRequestResult = {
  pullRequestId: 9001,
  url: 'https://dev.azure.com/example/TDG%20HRMS/_git/TDG%20HRMS/pullrequest/9001',
  title: 'Staging: sprint 64',
  sourceBranch: 'release/sprint-64-demo',
  targetBranch: 'Staging',
  repositoryId: 'repo-guid',
  repositoryName: 'TDG HRMS',
  status: 'active',
};

describe('createCreatePullRequestHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the create receipt as JSON', async () => {
    vi.mocked(createPullRequest).mockResolvedValue(receipt);
    const handler = createCreatePullRequestHandler({} as AzureDevOpsClient);
    const result = await handler({
      repository: 'TDG HRMS',
      sourceBranch: 'release/sprint-64-demo',
      targetBranch: 'Staging',
      title: 'Staging: sprint 64',
    });

    expect(result.isError).toBeUndefined();
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual(receipt);
  });

  it('returns isError when createPullRequest throws', async () => {
    vi.mocked(createPullRequest).mockRejectedValue(new Error('Repository not found'));
    const handler = createCreatePullRequestHandler({} as AzureDevOpsClient);
    const result = await handler({
      repository: 'Missing',
      sourceBranch: 'a',
      targetBranch: 'b',
      title: 'x',
    });

    expect(result.isError).toBe(true);
    expect((result.content[0] as { text: string }).text).toBe('Repository not found');
  });
});
