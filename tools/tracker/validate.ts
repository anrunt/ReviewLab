import { posix } from "node:path";
import {
  parseDependencyTarget,
  type FeatureTracker,
  type IssueDependency,
  type IssueRecord,
  type TrackerSnapshot,
} from "./reader.js";

export type ValidationErrorCode =
  | "duplicate-issue-number"
  | "heading-number-mismatch"
  | "missing-status"
  | "invalid-status"
  | "invalid-dependency"
  | "dependency-number-mismatch"
  | "missing-dependency"
  | "ambiguous-dependency"
  | "self-dependency"
  | "dependency-cycle";

export interface ValidationError {
  code: ValidationErrorCode;
  sourceId: string;
  filePath: string;
  message: string;
  raw?: string;
  cycle?: string[];
}

export interface TrackerValidationReport {
  valid: boolean;
  featuresChecked: number;
  issuesChecked: number;
  errors: ValidationError[];
}

const VALID_STATUSES = [
  "needs-triage",
  "needs-info",
  "ready-for-agent",
  "ready-for-human",
  "wontfix",
  "done",
] as const;

const VALID_STATUS_SET = new Set<string>(VALID_STATUSES);

export function validateTracker(snapshot: TrackerSnapshot): TrackerValidationReport {
  const errors: ValidationError[] = [];
  const allIssues: IssueRecord[] = [];
  const adjacency = new Map<string, IssueRecord[]>();

  for (const feature of snapshot.features) {
    validateDuplicateNumbers(feature, errors);

    for (const issue of feature.issues) {
      allIssues.push(issue);
      validateIssueMetadata(issue, errors);
      validateIssueDependencies(snapshot, issue, errors, adjacency);
    }
  }

  detectDependencyCycles(allIssues, adjacency, errors);

  return {
    valid: errors.length === 0,
    featuresChecked: snapshot.features.length,
    issuesChecked: allIssues.length,
    errors,
  };
}

function validateDuplicateNumbers(feature: FeatureTracker, errors: ValidationError[]): void {
  const byNumber = new Map<number, IssueRecord[]>();

  for (const issue of feature.issues) {
    const numeric = Number.parseInt(issue.number, 10);
    const existing = byNumber.get(numeric);

    if (existing) {
      existing.push(issue);
    } else {
      byNumber.set(numeric, [issue]);
    }
  }

  for (const issues of byNumber.values()) {
    if (issues.length <= 1) {
      continue;
    }

    const [first] = issues;

    if (!first) {
      continue;
    }

    const paths = issues.map((issue) => issue.filePath).join(", ");

    errors.push({
      code: "duplicate-issue-number",
      sourceId: first.id,
      filePath: first.filePath,
      message: `Duplicate issue number ${first.number} in feature "${feature.name}": ${paths}.`,
    });
  }
}

function validateIssueMetadata(issue: IssueRecord, errors: ValidationError[]): void {
  if (issue.headingNumber === null) {
    errors.push({
      code: "heading-number-mismatch",
      sourceId: issue.id,
      filePath: issue.filePath,
      message: `Heading is missing issue number ${issue.number} (expected "# ${issue.number}: ...").`,
    });
  } else if (Number.parseInt(issue.headingNumber, 10) !== Number.parseInt(issue.number, 10)) {
    errors.push({
      code: "heading-number-mismatch",
      sourceId: issue.id,
      filePath: issue.filePath,
      message: `Filename number ${issue.number} does not match heading number ${issue.headingNumber}.`,
    });
  }

  if (issue.status === null) {
    errors.push({
      code: "missing-status",
      sourceId: issue.id,
      filePath: issue.filePath,
      message: `Missing Status field. Expected one of: ${VALID_STATUSES.join(", ")}.`,
    });
  } else if (!VALID_STATUS_SET.has(issue.status)) {
    errors.push({
      code: "invalid-status",
      sourceId: issue.id,
      filePath: issue.filePath,
      message: `Unknown status "${issue.status}". Expected one of: ${VALID_STATUSES.join(", ")}.`,
    });
  }
}

function validateIssueDependencies(
  snapshot: TrackerSnapshot,
  issue: IssueRecord,
  errors: ValidationError[],
  adjacency: Map<string, IssueRecord[]>,
): void {
  const targets: IssueRecord[] = [];
  const seenTargets = new Set<string>();

  for (const dependency of issue.dependencies) {
    const resolved = resolveDependencyForValidation(snapshot, issue, dependency, errors);

    if (resolved && !seenTargets.has(resolved.filePath)) {
      seenTargets.add(resolved.filePath);
      targets.push(resolved);
    }
  }

  adjacency.set(issue.filePath, targets);
}

function resolveDependencyForValidation(
  snapshot: TrackerSnapshot,
  issue: IssueRecord,
  dependency: IssueDependency,
  errors: ValidationError[],
): IssueRecord | null {
  if (dependency.id === null || dependency.feature === null || dependency.number === null) {
    if (dependency.target !== null && dependency.number !== null) {
      const parsedTarget = parseDependencyTarget(issue.feature, dependency.target);

      if (
        parsedTarget !== null &&
        Number.parseInt(dependency.number, 10) !== Number.parseInt(parsedTarget.number, 10)
      ) {
        errors.push({
          code: "dependency-number-mismatch",
          sourceId: issue.id,
          filePath: issue.filePath,
          raw: dependency.raw,
          message: `Dependency label number ${dependency.number} conflicts with target "${dependency.target}" (${parsedTarget.feature}/${parsedTarget.number}).`,
        });

        return null;
      }
    }

    errors.push({
      code: "invalid-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Malformed or unrecognized dependency reference: "${dependency.raw}".`,
    });

    return null;
  }

  const targetFeature = snapshot.features.find((feature) => feature.name === dependency.feature);

  if (!targetFeature) {
    errors.push({
      code: "missing-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Dependency "${dependency.id}" references unknown feature "${dependency.feature}".`,
    });

    return null;
  }

  const targetNumeric = Number.parseInt(dependency.number, 10);
  const matches = targetFeature.issues.filter((candidate) => Number.parseInt(candidate.number, 10) === targetNumeric);

  if (matches.length === 0) {
    errors.push({
      code: "missing-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Dependency target "${dependency.id}" does not exist.`,
    });

    return null;
  }

  if (matches.length > 1) {
    const paths = matches.map((candidate) => candidate.filePath).join(", ");

    errors.push({
      code: "ambiguous-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Dependency "${dependency.id}" is ambiguous: ${paths}.`,
    });

    return null;
  }

  const [targetIssue] = matches;

  if (!targetIssue) {
    return null;
  }

  if (dependency.target !== null && posix.basename(targetIssue.filePath) !== posix.basename(dependency.target)) {
    errors.push({
      code: "missing-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Dependency link "${dependency.target}" does not match existing file "${posix.basename(targetIssue.filePath)}".`,
    });

    return null;
  }

  if (targetIssue.filePath === issue.filePath) {
    errors.push({
      code: "self-dependency",
      sourceId: issue.id,
      filePath: issue.filePath,
      raw: dependency.raw,
      message: `Issue ${issue.id} cannot depend on itself.`,
    });

    return null;
  }

  return targetIssue;
}

function detectDependencyCycles(
  allIssues: IssueRecord[],
  adjacency: Map<string, IssueRecord[]>,
  errors: ValidationError[],
): void {
  const visitState = new Map<string, "visiting" | "visited">();
  const reportedCycles = new Set<string>();

  for (const issue of allIssues) {
    if (!visitState.has(issue.filePath)) {
      walkDependencyGraph(issue, adjacency, visitState, [], reportedCycles, errors);
    }
  }
}

function walkDependencyGraph(
  current: IssueRecord,
  adjacency: Map<string, IssueRecord[]>,
  visitState: Map<string, "visiting" | "visited">,
  stack: IssueRecord[],
  reportedCycles: Set<string>,
  errors: ValidationError[],
): void {
  visitState.set(current.filePath, "visiting");
  stack.push(current);

  const neighbors = adjacency.get(current.filePath) ?? [];

  for (const neighbor of neighbors) {
    const state = visitState.get(neighbor.filePath);

    if (state === "visiting") {
      recordCycle(stack, neighbor, reportedCycles, errors);
    } else if (state === undefined) {
      walkDependencyGraph(neighbor, adjacency, visitState, stack, reportedCycles, errors);
    }
  }

  stack.pop();
  visitState.set(current.filePath, "visited");
}

function recordCycle(
  stack: IssueRecord[],
  cycleTarget: IssueRecord,
  reportedCycles: Set<string>,
  errors: ValidationError[],
): void {
  const startIndex = stack.findIndex((item) => item.filePath === cycleTarget.filePath);

  if (startIndex === -1) {
    return;
  }

  const rawLoop = stack.slice(startIndex);
  const rotatedLoop = rotateCycleToSmallestId(rawLoop);
  const [first] = rotatedLoop;

  if (!first) {
    return;
  }

  const cycleIds = [...rotatedLoop.map((item) => item.id), first.id];
  const cycleKey = cycleIds.join(" -> ");

  if (reportedCycles.has(cycleKey)) {
    return;
  }

  reportedCycles.add(cycleKey);

  errors.push({
    code: "dependency-cycle",
    sourceId: first.id,
    filePath: first.filePath,
    message: `Dependency cycle detected: ${cycleKey}.`,
    cycle: cycleIds,
  });
}

function rotateCycleToSmallestId(loop: IssueRecord[]): IssueRecord[] {
  let minIndex = 0;

  for (let index = 1; index < loop.length; index++) {
    const candidate = loop[index];
    const currentMin = loop[minIndex];

    if (candidate && currentMin && candidate.id < currentMin.id) {
      minIndex = index;
    }
  }

  return [...loop.slice(minIndex), ...loop.slice(0, minIndex)];
}
