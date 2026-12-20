import {
  TrackerError,
  type FeatureTracker,
  type IssueRecord,
  type TrackerSnapshot,
} from "./reader.js";
import { evaluateReadiness, resolveDependency } from "./readiness.js";

export type GraphNodeCategory = "ready" | "scheduled" | "blocked-by-non-agent" | "non-agent" | "done";

export interface GraphDependencyRef {
  id: string;
  feature: string;
  number: string;
  status: string;
  external: boolean;
}

export interface GraphDependentRef {
  id: string;
  number: string;
}

export interface GraphNode {
  id: string;
  feature: string;
  number: string;
  title: string;
  status: string;
  stage: string | null;
  category: GraphNodeCategory;
  wave: number | null;
  dependencies: GraphDependencyRef[];
  dependents: GraphDependentRef[];
  specPath: string;
  filePath: string;
}

export interface GraphWave {
  wave: number;
  nodes: GraphNode[];
}

export interface FeatureGraph {
  feature: string;
  specPath: string;
  direction: "prerequisite -> dependent";
  concurrencyNote: string;
  ready: GraphNode[];
  nextWaves: GraphWave[];
  nonAgent: GraphNode[];
  done: GraphNode[];
  nodes: GraphNode[];
}

const KNOWN_STATUSES = new Set([
  "needs-triage",
  "needs-info",
  "ready-for-agent",
  "ready-for-human",
  "wontfix",
  "done",
]);

const GRAPH_DIRECTION = "prerequisite -> dependent" as const;

const GRAPH_CONCURRENCY_NOTE =
  "Independent issues have no declared tracker dependency, but may still conflict in code or shared files.";

export function buildFeatureGraph(snapshot: TrackerSnapshot, feature: FeatureTracker): FeatureGraph {
  const errors: string[] = [];

  collectDuplicateNumberErrors(feature, errors);

  const dependenciesByIssueId = new Map<string, GraphDependencyRef[]>();
  const dependentsByIssueId = new Map<string, GraphDependentRef[]>();
  const resolvedIssuesById = new Map<string, IssueRecord>();

  for (const issue of feature.issues) {
    resolvedIssuesById.set(issue.id, issue);
    dependenciesByIssueId.set(issue.id, []);
    dependentsByIssueId.set(issue.id, []);
    validateIssueStatus(issue, errors);
  }

  for (const issue of feature.issues) {
    const resolvedDeps = resolveIssueDependencies(snapshot, feature.name, issue, resolvedIssuesById, errors);

    dependenciesByIssueId.set(issue.id, resolvedDeps);

    for (const dependency of resolvedDeps) {
      if (dependency.external) {
        continue;
      }

      const dependents = dependentsByIssueId.get(dependency.id);

      if (dependents) {
        dependents.push({
          id: issue.id,
          number: issue.number,
        });
      }
    }
  }

  if (errors.length === 0) {
    collectCycleErrors(snapshot, feature.issues, errors);
  }

  if (errors.length > 0) {
    throw new TrackerError(
      `Cannot build dependency graph for "${feature.name}":\n${errors.map((err) => `  - ${err}`).join("\n")}`,
    );
  }

  const [featureReadiness] = evaluateReadiness(snapshot, [feature]);
  const readyIds = new Set((featureReadiness?.ready ?? []).map((issue) => issue.id));

  const waveByIssueId = new Map<string, number>();
  const completedOrScheduled = new Set<string>();

  for (const issue of feature.issues) {
    if (issue.status === "done") {
      completedOrScheduled.add(issue.id);
    } else if (readyIds.has(issue.id)) {
      waveByIssueId.set(issue.id, 1);
      completedOrScheduled.add(issue.id);
    }
  }

  const waveIssueIds = computeNextWaveIds(
    feature.issues,
    dependenciesByIssueId,
    readyIds,
    completedOrScheduled,
    waveByIssueId,
  );

  const nodes: GraphNode[] = [];
  const nodeById = new Map<string, GraphNode>();
  const ready: GraphNode[] = [];
  const nonAgent: GraphNode[] = [];
  const done: GraphNode[] = [];

  for (const issue of feature.issues) {
    const status = issue.status ?? "";
    const dependencies = dependenciesByIssueId.get(issue.id) ?? [];
    const dependents = dependentsByIssueId.get(issue.id) ?? [];
    const wave = waveByIssueId.get(issue.id) ?? null;
    const category = classifyNode(status, readyIds.has(issue.id), wave);

    const node: GraphNode = {
      id: issue.id,
      feature: issue.feature,
      number: issue.number,
      title: issue.title,
      status,
      stage: issue.stage,
      category,
      wave,
      dependencies,
      dependents,
      specPath: issue.specPath,
      filePath: issue.filePath,
    };

    nodes.push(node);
    nodeById.set(node.id, node);

    if (category === "ready") {
      ready.push(node);
    } else if (category === "non-agent" || category === "blocked-by-non-agent") {
      nonAgent.push(node);
    } else if (category === "done") {
      done.push(node);
    }
  }

  const nextWaves: GraphWave[] = waveIssueIds.map((entry) => ({
    wave: entry.wave,
    nodes: entry.ids.flatMap((id) => {
      const node = nodeById.get(id);

      return node ? [node] : [];
    }),
  }));

  return {
    feature: feature.name,
    specPath: feature.specPath,
    direction: GRAPH_DIRECTION,
    concurrencyNote: GRAPH_CONCURRENCY_NOTE,
    ready,
    nextWaves,
    nonAgent,
    done,
    nodes,
  };
}

function collectDuplicateNumberErrors(feature: FeatureTracker, errors: string[]): void {
  const issuesByNumeric = new Map<number, IssueRecord[]>();

  for (const issue of feature.issues) {
    const numeric = Number.parseInt(issue.number, 10);
    const group = issuesByNumeric.get(numeric);

    if (group) {
      group.push(issue);
    } else {
      issuesByNumeric.set(numeric, [issue]);
    }
  }

  for (const [numeric, group] of issuesByNumeric) {
    if (group.length > 1) {
      const files = group.map((issue) => issue.filePath).join(", ");

      errors.push(`duplicate issue number ${numeric} in "${feature.name}": ${files}`);
    }
  }
}

function validateIssueStatus(issue: IssueRecord, errors: string[]): void {
  if (issue.status === null) {
    errors.push(`${issue.id} (${issue.filePath}): missing Status`);

    return;
  }

  if (!KNOWN_STATUSES.has(issue.status)) {
    errors.push(`${issue.id} (${issue.filePath}): unknown Status "${issue.status}"`);
  }
}

function resolveIssueDependencies(
  snapshot: TrackerSnapshot,
  currentFeature: string,
  issue: IssueRecord,
  resolvedIssuesById: Map<string, IssueRecord>,
  errors: string[],
): GraphDependencyRef[] {
  const resolvedDeps: GraphDependencyRef[] = [];
  const seenIds = new Set<string>();

  for (const dependency of issue.dependencies) {
    const resolved = resolveDependency(snapshot, dependency);

    if (resolved.kind === "error") {
      errors.push(`${issue.id} (${issue.filePath}): ${resolved.reason} dependency "${resolved.raw}"`);

      continue;
    }

    const target = resolved.issue;

    if (target.id === issue.id) {
      errors.push(`${issue.id} (${issue.filePath}): issue depends on itself`);

      continue;
    }

    if (target.status === null || !KNOWN_STATUSES.has(target.status)) {
      if (!resolvedIssuesById.has(target.id)) {
        validateIssueStatus(target, errors);
        resolvedIssuesById.set(target.id, target);
      }

      continue;
    }

    if (seenIds.has(target.id)) {
      continue;
    }

    seenIds.add(target.id);
    resolvedIssuesById.set(target.id, target);

    resolvedDeps.push({
      id: target.id,
      feature: target.feature,
      number: target.number,
      status: target.status,
      external: target.feature !== currentFeature,
    });
  }

  return resolvedDeps;
}

function collectCycleErrors(snapshot: TrackerSnapshot, startIssues: IssueRecord[], errors: string[]): void {
  const visitState = new Map<string, "visiting" | "visited">();
  const stack: string[] = [];
  const reportedCycles = new Set<string>();

  for (const issue of startIssues) {
    if (visitState.has(issue.id)) {
      continue;
    }

    visitForCycles(snapshot, issue, visitState, stack, reportedCycles, errors);
  }
}

function visitForCycles(
  snapshot: TrackerSnapshot,
  issue: IssueRecord,
  visitState: Map<string, "visiting" | "visited">,
  stack: string[],
  reportedCycles: Set<string>,
  errors: string[],
): void {
  visitState.set(issue.id, "visiting");
  stack.push(issue.id);

  for (const dependency of issue.dependencies) {
    const resolved = resolveDependency(snapshot, dependency);

    if (resolved.kind === "error") {
      continue;
    }

    const target = resolved.issue;
    const state = visitState.get(target.id);

    if (state === "visiting") {
      const cycleStartIndex = stack.indexOf(target.id);

      if (cycleStartIndex !== -1) {
        const cycleNodes = [...stack.slice(cycleStartIndex), target.id];
        const cycleKey = cycleNodes.join(" -> ");

        if (!reportedCycles.has(cycleKey)) {
          reportedCycles.add(cycleKey);
          errors.push(`dependency cycle (blocked by): ${cycleKey}`);
        }
      }

      continue;
    }

    if (state === "visited") {
      continue;
    }

    visitForCycles(snapshot, target, visitState, stack, reportedCycles, errors);
  }

  stack.pop();
  visitState.set(issue.id, "visited");
}

function computeNextWaveIds(
  issues: IssueRecord[],
  dependenciesByIssueId: Map<string, GraphDependencyRef[]>,
  readyIds: Set<string>,
  completedOrScheduled: Set<string>,
  waveByIssueId: Map<string, number>,
): { wave: number; ids: string[] }[] {
  let remaining = issues.filter((issue) => issue.status === "ready-for-agent" && !readyIds.has(issue.id));
  const nextWaves: { wave: number; ids: string[] }[] = [];
  let waveNumber = 2;

  while (remaining.length > 0) {
    const waveIssues: IssueRecord[] = [];
    const stillRemaining: IssueRecord[] = [];

    for (const issue of remaining) {
      const dependencies = dependenciesByIssueId.get(issue.id) ?? [];

      const canSchedule = dependencies.every(
        (dependency) => dependency.status === "done" || completedOrScheduled.has(dependency.id),
      );

      if (canSchedule) {
        waveIssues.push(issue);
      } else {
        stillRemaining.push(issue);
      }
    }

    if (waveIssues.length === 0) {
      break;
    }

    nextWaves.push({
      wave: waveNumber,
      ids: waveIssues.map((issue) => issue.id),
    });

    for (const issue of waveIssues) {
      waveByIssueId.set(issue.id, waveNumber);
      completedOrScheduled.add(issue.id);
    }

    remaining = stillRemaining;
    waveNumber++;
  }

  return nextWaves;
}

function classifyNode(status: string, isReady: boolean, wave: number | null): GraphNodeCategory {
  if (status === "done") {
    return "done";
  }

  if (status !== "ready-for-agent") {
    return "non-agent";
  }

  if (isReady) {
    return "ready";
  }

  if (wave !== null) {
    return "scheduled";
  }

  return "blocked-by-non-agent";
}
