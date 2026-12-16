import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PullRequestStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import type { AzureDevOpsClient } from '../client.js';
import type { AzureDevOpsConfig } from '../types.js';
import { createPullRequest } from '../pull-request-create.js';

const mockConfig: AzureDevOpsConfig = {
  orgUrl: 'https://dev.azure.com/example',
  project: 'TDG HRMS',
  token: 'token',
};

const mockGitApi = {
  getRepository: vi.fn(),
  getRepositories: vi.fn(),
  createPullRequest: vi.fn(),
};

const mockClient = {
  config: mockConfig,
  getGitApi: vi.fn().mockResolvedValue(mockGitApi),
} as unknown as AzureDevOpsClient;

describe('createPullRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGitApi.getRepositories.mockResolvedValue([
      { id: 'repo-guid', name: 'TDG HRMS' },
      { id: 'repo-db', name: 'TDG HRMS DB' },
    ]);
    mockGitApi.createPullRequest.mockResolvedValue({
      pullRequestId: 9001,
      title: 'Staging: sprint 64',
      status: PullRequestStatus.Active,
      sourceRefName: 'refs/heads/release/sprint-64-demo',
      targetRefName: 'refs/heads/Staging',
      repository: { id: 'repo-guid', name: 'TDG HRMS' },
    });
  });

  it('creates a pull request by repository name and returns a web URL receipt', async () => {
    const result = await createPullRequest(mockClient, {
      repository: 'TDG HRMS',
      sourceBranch: 'release/sprint-64-demo',
      targetBranch: 'Staging',
      title: 'Staging: sprint 64',
      description: 'Cherry-picks for sprint 64',
      workItemIds: [162833, 155120],
    });

    expect(mockGitApi.createPullRequest).toHaveBeenCalledWith(
      {
        sourceRefName: 'refs/heads/release/sprint-64-demo',
        targetRefName: 'refs/heads/Staging',
        title: 'Staging: sprint 64',
        description: 'Cherry-picks for sprint 64',
        workItemRefs: [{ id: '162833' }, { id: '155120' }],
      },
      'repo-guid',
      'TDG HRMS',
    );
    expect(result).toEqual({
      pullRequestId: 9001,
      url: 'https://dev.azure.com/example/TDG%20HRMS/_git/TDG%20HRMS/pullrequest/9001',
      title: 'Staging: sprint 64',
      sourceBranch: 'release/sprint-64-demo',
      targetBranch: 'Staging',
      repositoryId: 'repo-guid',
      repositoryName: 'TDG HRMS',
      status: 'active',
    });
  });

  it('resolves repository by GUID without listing all repos', async () => {
    mockGitApi.getRepository.mockResolvedValue({ id: 'repo-db', name: 'TDG HRMS DB' });
    mockGitApi.createPullRequest.mockResolvedValue({
      pullRequestId: 42,
      title: 'DB staging',
      status: PullRequestStatus.Active,
      sourceRefName: 'refs/heads/release/sprint-64-db',
      targetRefName: 'refs/heads/Staging',
      repository: { id: 'repo-db', name: 'TDG HRMS DB' },
    });

    await createPullRequest(mockClient, {
      repository: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      sourceBranch: 'release/sprint-64-db',
      targetBranch: 'Staging',
      title: 'DB staging',
    });

    expect(mockGitApi.getRepository).toHaveBeenCalledWith(
      'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      'TDG HRMS',
    );
    expect(mockGitApi.getRepositories).not.toHaveBeenCalled();
  });

  it('rejects empty title and identical source/target', async () => {
    await expect(
      createPullRequest(mockClient, {
        repository: 'TDG HRMS',
        sourceBranch: 'Staging',
        targetBranch: 'Staging',
        title: 'x',
      }),
    ).rejects.toThrow('Source and target branches must be different');

    await expect(
      createPullRequest(mockClient, {
        repository: 'TDG HRMS',
        sourceBranch: 'a',
        targetBranch: 'b',
        title: '  ',
      }),
    ).rejects.toThrow('Title is required');
  });

  it('rejects unknown repository names', async () => {
    await expect(
      createPullRequest(mockClient, {
        repository: 'Missing Repo',
        sourceBranch: 'a',
        targetBranch: 'b',
        title: 'x',
      }),
    ).rejects.toThrow('Repository not found: Missing Repo');
  });
});
