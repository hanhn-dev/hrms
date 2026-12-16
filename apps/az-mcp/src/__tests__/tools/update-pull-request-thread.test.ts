import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@hrms/azure-devops', () => ({
  updatePullRequestThreadStatus: vi.fn(),
  PULL_REQUEST_THREAD_STATUS_OPTIONS: ['active', 'fixed', 'wontfix', 'closed', 'bydesign', 'pending'],
  AzureDevOpsClient: vi.fn(),
}));

import { updatePullRequestThreadStatus } from '@hrms/azure-devops';
import type { AzureDevOpsClient, UpdatePullRequestThreadStatusResponse } from '@hrms/azure-devops';
import { createUpdatePullRequestThreadHandler } from '../../tools/update-pull-request-thread.js';

const mockClient = {} as AzureDevOpsClient;

const mockReceipt: UpdatePullRequestThreadStatusResponse = {
  pullRequestId: 501,
  threadId: 11,
  status: 'fixed',
  headCommitId: 'abc123',
};

describe('az_update_pull_request_thread tool handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a status-update receipt', async () => {
    vi.mocked(updatePullRequestThreadStatus).mockResolvedValue(mockReceipt);
    const handler = createUpdatePullRequestThreadHandler(mockClient);
    const result = await handler({
      pullRequest: 501,
      threadId: 11,
      status: 'fixed',
    });

    expect(result.isError).toBeFalsy();
    expect(updatePullRequestThreadStatus).toHaveBeenCalledWith(mockClient, {
      pullRequest: 501,
      threadId: 11,
      status: 'fixed',
    });
    const parsed = JSON.parse(result.content[0]!.text) as UpdatePullRequestThreadStatusResponse;
    expect(parsed.status).toBe('fixed');
  });
});
