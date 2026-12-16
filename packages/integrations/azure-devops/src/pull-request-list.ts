import {
  PullRequestStatus,
  type GitPullRequest,
  type GitPullRequestSearchCriteria,
} from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import { getAzureDevOpsErrorMessage, type AzureDevOpsClient } from './client.js';
import { mapGitPullRequestToCandidate } from './pull-requests.js';
import type { ListPullRequestsFilter, ListPullRequestsResult, PullRequestCandidate } from './types.js';

const DEFAULT_TOP = 50;
const MAX_TOP = 100;

function clampTop(top: number | undefined): number {
  return Math.min(Math.max(top ?? DEFAULT_TOP, 1), MAX_TOP);
}

/** Normalize a bare branch name to refs/heads/...; leave full refs unchanged. */
export function normalizeGitRefName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return trimmed;
  }
  if (trimmed.startsWith('refs/')) {
    return trimmed;
  }
  return `refs/heads/${trimmed.replace(/^heads\//, '')}`;
}

function statusEnum(status: string | undefined): PullRequestStatus {
  switch ((status ?? 'active').trim().toLowerCase()) {
    case 'completed':
      return PullRequestStatus.Completed;
    case 'abandoned':
      return PullRequestStatus.Abandoned;
    case 'all':
      return PullRequestStatus.All;
    default:
      return PullRequestStatus.Active;
  }
}

function mapPage(
  client: AzureDevOpsClient,
  pullRequests: readonly GitPullRequest[],
): PullRequestCandidate[] {
  return pullRequests.flatMap((pullRequest) => {
    if (typeof pullRequest.pullRequestId !== 'number') {
      return [];
    }

    const repositoryId = pullRequest.repository?.id ?? '';
    const projectId =
      pullRequest.repository?.project?.id ?? pullRequest.repository?.project?.name ?? client.config.project;
    if (repositoryId.length === 0) {
      return [];
    }

    return [
      mapGitPullRequestToCandidate(pullRequest, client.config.orgUrl, {
        repositoryId,
        projectId,
        pullRequestId: pullRequest.pullRequestId,
      }),
    ];
  });
}

/**
 * Lists pull requests by source/target branch (and optional repository/status).
 * Prefer this over work-item-linked search when finding the PR for the current branch.
 */
export async function listPullRequests(
  client: AzureDevOpsClient,
  filter: ListPullRequestsFilter = {},
): Promise<ListPullRequestsResult> {
  const top = clampTop(filter.top);
  const gitApi = await client.getGitApi();
  const searchCriteria: GitPullRequestSearchCriteria = {
    status: statusEnum(filter.status),
  };

  const sourceRefName = filter.sourceRefName?.trim();
  if (sourceRefName && sourceRefName.length > 0) {
    searchCriteria.sourceRefName = normalizeGitRefName(sourceRefName);
  }
  const targetRefName = filter.targetRefName?.trim();
  if (targetRefName && targetRefName.length > 0) {
    searchCriteria.targetRefName = normalizeGitRefName(targetRefName);
  }

  const repositoryId = filter.repositoryId?.trim();
  let page: GitPullRequest[];
  try {
    if (repositoryId && repositoryId.length > 0) {
      page = await gitApi.getPullRequests(
        repositoryId,
        searchCriteria,
        client.config.project,
        undefined,
        0,
        top,
      );
    } else {
      page = await gitApi.getPullRequestsByProject(
        client.config.project,
        searchCriteria,
        undefined,
        0,
        top,
      );
    }
  } catch (error) {
    throw new Error(`Azure DevOps pull request API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  const rows = page ?? [];
  return {
    results: mapPage(client, rows),
    truncated: rows.length >= top,
  };
}
