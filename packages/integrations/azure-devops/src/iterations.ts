import { TimeFrame, type TeamSettingsIteration } from 'azure-devops-node-api/interfaces/WorkInterfaces.js';
import {
  TreeStructureGroup,
  type WorkItemClassificationNode,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces.js';
import {
  getAzureDevOpsErrorMessage,
  withAzureDevOpsTimeout,
  type AzureDevOpsClient,
} from './client.js';
import { listWorkItems } from './work-items.js';
import type { AzureDevOpsConfig, TeamIteration, TeamIterationTimeframe, WorkItemSummary } from './types.js';

/** Depth for project iteration classification tree (team → PSI → sprint). */
const ITERATION_DEPTH = 10;

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (value == null) {
    return null;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  if (Number.isNaN(value.getTime())) {
    return null;
  }
  return value.toISOString();
}

/**
 * Converts a classification-node path (`\Project\Iteration\Team\Sprint`) into the
 * iteration path stored on a work item (`Project\Team\Sprint`).
 */
export function toWorkItemIterationPath(nodePath: string, project: string): string {
  const trimmed = nodePath.trim().replace(/^\\+/, '');
  const iterationRoot = `${project}\\Iteration`;
  if (trimmed === iterationRoot || trimmed === project) {
    return project;
  }

  const iterationPrefix = `${iterationRoot}\\`;
  if (trimmed.startsWith(iterationPrefix)) {
    return `${project}\\${trimmed.slice(iterationPrefix.length)}`;
  }

  return trimmed;
}

function timeFrameFromDates(
  startDate: string | null,
  finishDate: string | null,
): TeamIterationTimeframe | null {
  if (startDate == null || finishDate == null) {
    return null;
  }
  const start = Date.parse(startDate);
  const finish = Date.parse(finishDate);
  if (Number.isNaN(start) || Number.isNaN(finish)) {
    return null;
  }
  const now = Date.now();
  if (now < start) {
    return 'future';
  }
  if (now > finish) {
    return 'past';
  }
  return 'current';
}

function flattenIterationNodes(
  node: WorkItemClassificationNode,
  project: string,
  iterations: TeamIteration[],
  isRoot: boolean,
): void {
  if (!isRoot && typeof node.path === 'string') {
    const path = toWorkItemIterationPath(node.path, project);
    const name =
      typeof node.name === 'string' && node.name.trim().length > 0
        ? node.name.trim()
        : (path.split('\\').at(-1) ?? path);
    if (path.length > 0 && path !== project && name.length > 0) {
      const startDate = toIsoDate(node.attributes?.['startDate'] as Date | string | null | undefined);
      const finishDate = toIsoDate(node.attributes?.['finishDate'] as Date | string | null | undefined);
      const id =
        typeof node.identifier === 'string' && node.identifier.trim().length > 0
          ? node.identifier.trim()
          : typeof node.id === 'number'
            ? String(node.id)
            : path;
      iterations.push({
        id,
        name,
        path,
        timeFrame: timeFrameFromDates(startDate, finishDate),
        startDate,
        finishDate,
      });
    }
  }

  for (const child of node.children ?? []) {
    flattenIterationNodes(child, project, iterations, false);
  }
}

function normalizeTimeFrame(timeFrame: TimeFrame | undefined): TeamIterationTimeframe | null {
  switch (timeFrame) {
    case TimeFrame.Past:
      return 'past';
    case TimeFrame.Current:
      return 'current';
    case TimeFrame.Future:
      return 'future';
    default:
      return null;
  }
}

function mapTeamIteration(iteration: TeamSettingsIteration): TeamIteration | null {
  if (typeof iteration.id !== 'string' || typeof iteration.name !== 'string' || typeof iteration.path !== 'string') {
    return null;
  }

  return {
    id: iteration.id,
    name: iteration.name,
    path: iteration.path,
    timeFrame: normalizeTimeFrame(iteration.attributes?.timeFrame),
    startDate: toIsoDate(iteration.attributes?.startDate),
    finishDate: toIsoDate(iteration.attributes?.finishDate),
  };
}

/** Newest sprints first: start DESC, then finish DESC; undated rows sink. */
function sortByStartThenFinishDesc(left: TeamIteration, right: TeamIteration): number {
  const leftStart = left.startDate ?? '';
  const rightStart = right.startDate ?? '';
  if (leftStart !== rightStart) {
    return rightStart.localeCompare(leftStart);
  }
  const leftFinish = left.finishDate ?? '';
  const rightFinish = right.finishDate ?? '';
  return rightFinish.localeCompare(leftFinish);
}

/**
 * Lists every iteration path in the project classification tree (all teams /
 * PSIs / sprints). Prefer this for cross-team search UIs; use
 * `listTeamIterations` when a specific team's backlog selection is required.
 */
export async function listProjectIterations(client: AzureDevOpsClient): Promise<TeamIteration[]> {
  const project = client.config.project;
  const witApi = await client.getWorkItemTrackingApi();

  let root: WorkItemClassificationNode;
  try {
    root = await withAzureDevOpsTimeout(
      witApi.getClassificationNode(project, TreeStructureGroup.Iterations, undefined, ITERATION_DEPTH),
    );
  } catch (error) {
    throw new Error(`Azure DevOps iteration path error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  const iterations: TeamIteration[] = [];
  flattenIterationNodes(root, project, iterations, true);
  return iterations.sort(sortByStartThenFinishDesc);
}

/**
 * Lists a team's sprints (Azure DevOps Team Iterations), including start/finish
 * dates and whether each is past, current, or future. When `team` is omitted,
 * uses the client's configured team context.
 *
 * The optional `timeframe` argument is applied **after** the Work API response.
 * Azure DevOps `$timeframe` only accepts `current` reliably; `past` / `future`
 * are rejected by the service, so we always fetch the full team list and filter
 * locally when a timeframe is requested.
 */
export async function listTeamIterations(
  client: AzureDevOpsClient,
  timeframe?: TeamIterationTimeframe,
  team?: string,
): Promise<TeamIteration[]> {
  const workApi = await client.getWorkApi();
  const trimmedTeam = team?.trim();
  const teamContext =
    trimmedTeam && trimmedTeam.length > 0
      ? { ...client.teamContext, team: trimmedTeam }
      : client.teamContext;

  let rawIterations: TeamSettingsIteration[];
  try {
    rawIterations = await withAzureDevOpsTimeout(workApi.getTeamIterations(teamContext));
  } catch (error) {
    throw new Error(`Azure DevOps work API error: ${getAzureDevOpsErrorMessage(error)}`);
  }

  const mapped = rawIterations
    .map(mapTeamIteration)
    .filter((iteration): iteration is TeamIteration => iteration !== null)
    .sort(sortByStartThenFinishDesc);

  if (timeframe == null) {
    return mapped;
  }

  return mapped.filter((iteration) => iteration.timeFrame === timeframe);
}

/**
 * Lists the work items assigned to one sprint (by iteration path). Reuses the
 * existing WIQL-backed `listWorkItems` lookup rather than Azure DevOps' raw
 * iteration-work-item relations API, since the iteration path is all that is
 * needed to scope the query and the result already matches `WorkItemSummary`.
 */
export async function getIterationWorkItems(
  client: AzureDevOpsClient,
  iterationPath: string,
  config: AzureDevOpsConfig,
): Promise<WorkItemSummary[]> {
  return withAzureDevOpsTimeout(
    listWorkItems(client, { iteration: iterationPath, top: 200 }, config),
  );
}
