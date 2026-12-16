import type { GitPullRequest, GitRepository } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import { PullRequestStatus } from 'azure-devops-node-api/interfaces/GitInterfaces.js';
import { getAzureDevOpsErrorMessage, withAzureDevOpsTimeout, type AzureDevOpsClient } from './client.js';
import { normalizeGitRefName } from './pull-request-list.js';
import type { CreatePullRequestInput, CreatePullRequestResult } from './types.js';

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireText(value: string | undefined, label: string): string {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    throw new Error(`${label} is required`);
  }
  return trimmed;
}

function stripHeadsPrefix(refName: string): string {
  return refName.replace(/^refs\/heads\//, '');
}

function normalizePullRequestStatus(status: PullRequestStatus | undefined): string {
  switch (status) {
    case PullRequestStatus.Active:
      return 'active';
    case PullRequestStatus.Abandoned:
      return 'abandoned';
    case PullRequestStatus.Completed:
      return 'completed';
    default:
      return 'not_set';
  }
}

function buildWebPullRequestUrl(
  orgUrl: string,
  project: string,
  repositoryName: string | null,
  repositoryId: string,
  pullRequestId: number,
): string {
  const repoSegment =
    repositoryName !== null && repositoryName.length > 0 ? repositoryName : repositoryId;
  return `${orgUrl.replace(/\/$/, '')}/${encodeURIComponent(project)}/_git/${encodeURIComponent(repoSegment)}/pullrequest/${pullRequestId}`;
}

async function resolveRepository(
  client: AzureDevOpsClient,
  repository: string,
): Promise<GitRepository> {
  const gitApi = await client.getGitApi();
  const project = client.config.project;
  const key = repository.trim();

  if (GUID_PATTERN.test(key)) {
    try {
      const byId = await withAzureDevOpsTimeout(gitApi.getRepository(key, project));
      if (byId?.id) {
        return byId;
      }
    } catch (error) {
      throw new Error(`Azure DevOps repository lookup error: ${getAzureDevOpsErrorMessage(error)}`);
    }
    throw new Error(`Repository not found: ${key}`);
  }

  try {
    const repositories = await withAzureDevOpsTimeout(gitApi.getRepositories(project));
    const matches = (repositories ?? []).filter(
      (repo) => typeof repo.name === 'string' && repo.name.localeCompare(key, undefined, { sensitivity: 'accent' }) === 0,
    );
    if (matches.length === 1 && matches[0]?.id) {
      return matches[0];
    }
    if (matches.length > 1) {
      throw new Error(`Multiple repositories named "${key}" in project ${project}`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Multiple repositories')) {
      throw error;
    }
    throw new Error(`Azure DevOps repository lookup error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  throw new Error(`Repository not found: ${key}`);
}

function mapCreateResult(
  client: AzureDevOpsClient,
  created: GitPullRequest,
  repository: GitRepository,
): CreatePullRequestResult {
  const pullRequestId = created.pullRequestId;
  if (typeof pullRequestId !== 'number' || pullRequestId <= 0) {
    throw new Error('Azure DevOps createPullRequest did not return a pull request id');
  }

  const repositoryId = created.repository?.id ?? repository.id ?? '';
  if (repositoryId.length === 0) {
    throw new Error('Azure DevOps createPullRequest did not return a repository id');
  }

  const rawName = created.repository?.name ?? repository.name;
  const repositoryName =
    typeof rawName === 'string' && rawName.trim().length > 0 ? rawName.trim() : null;
  const sourceRef = typeof created.sourceRefName === 'string' ? created.sourceRefName : '';
  const targetRef = typeof created.targetRefName === 'string' ? created.targetRefName : '';

  return {
    pullRequestId,
    url: buildWebPullRequestUrl(
      client.config.orgUrl,
      client.config.project,
      repositoryName,
      repositoryId,
      pullRequestId,
    ),
    title: typeof created.title === 'string' ? created.title : '',
    sourceBranch: stripHeadsPrefix(sourceRef),
    targetBranch: stripHeadsPrefix(targetRef),
    repositoryId,
    repositoryName,
    status: normalizePullRequestStatus(created.status),
  };
}

/**
 * Creates a pull request in the configured Azure DevOps project.
 */
export async function createPullRequest(
  client: AzureDevOpsClient,
  input: CreatePullRequestInput,
): Promise<CreatePullRequestResult> {
  const repositoryKey = requireText(input.repository, 'Repository');
  const title = requireText(input.title, 'Title');
  const sourceBranch = requireText(input.sourceBranch, 'Source branch');
  const targetBranch = requireText(input.targetBranch, 'Target branch');
  const sourceRefName = normalizeGitRefName(sourceBranch);
  const targetRefName = normalizeGitRefName(targetBranch);

  if (sourceRefName === targetRefName) {
    throw new Error('Source and target branches must be different');
  }

  const repository = await resolveRepository(client, repositoryKey);
  const repositoryId = repository.id;
  if (typeof repositoryId !== 'string' || repositoryId.length === 0) {
    throw new Error(`Repository "${repositoryKey}" has no id`);
  }

  const description =
    typeof input.description === 'string' && input.description.trim().length > 0
      ? input.description.trim()
      : undefined;

  const workItemRefs =
    input.workItemIds !== undefined && input.workItemIds.length > 0
      ? input.workItemIds
          .filter((id) => Number.isInteger(id) && id > 0)
          .map((id) => ({ id: String(id) }))
      : undefined;

  const gitApi = await client.getGitApi();
  try {
    const created = await withAzureDevOpsTimeout(
      gitApi.createPullRequest(
        {
          sourceRefName,
          targetRefName,
          title,
          description,
          workItemRefs,
        },
        repositoryId,
        client.config.project,
      ),
    );
    return mapCreateResult(client, created, repository);
  } catch (error) {
    if (error instanceof Error && error.message.includes('did not return a pull request id')) {
      throw error;
    }
    throw new Error(`Azure DevOps create pull request error: ${getAzureDevOpsErrorMessage(error)}`);
  }
}
