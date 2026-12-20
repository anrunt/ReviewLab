import { posix } from "node:path";
import {
  toIssueSummary,
  type FeatureTracker,
  type IssueDependency,
  type IssueRecord,
  type IssueSummary,
  type TrackerSnapshot,
} from "./reader.js";

export type DependencyErrorReason = "missing" | "ambiguous" | "unresolved";

export type BlockerReason = "incomplete" | DependencyErrorReason;

export type ResolvedDependency =
  | {
      kind: "resolved";
      issue: IssueRecord;
    }
  | {
      kind: "error";
      id: string | null;
      feature: string | null;
      number: string | null;
      reason: DependencyErrorReason;
      raw: string;
    };

export interface IssueBlocker {
  id: string | null;
  feature: string | null;
  number: string | null;
  title: string | null;
  status: string | null;
  reason: BlockerReason;
  raw: string;
}

export interface BlockedIssue extends IssueSummary {
  blockers: IssueBlocker[];
}

export interface FeatureReadiness {
  name: string;
  specPath: string;
  ready: IssueSummary[];
  blocked: BlockedIssue[];
}

export function evaluateReadiness(snapshot: TrackerSnapshot, features: FeatureTracker[]): FeatureReadiness[] {
  const results: FeatureReadiness[] = [];

  for (const feature of features) {
    const ready: IssueSummary[] = [];
    const blocked: BlockedIssue[] = [];

    for (const issue of feature.issues) {
      if (issue.status !== "ready-for-agent") {
        continue;
      }

      const blockers = collectUnsatisfiedDependencies(snapshot, issue);

      if (blockers.length === 0) {
        ready.push(toIssueSummary(issue));
      } else {
        blocked.push({
          ...toIssueSummary(issue),
          blockers,
        });
      }
    }

    results.push({
      name: feature.name,
      specPath: feature.specPath,
      ready,
      blocked,
    });
  }

  return results;
}

export function resolveDependency(snapshot: TrackerSnapshot, dependency: IssueDependency): ResolvedDependency {
  if (dependency.id === null || dependency.feature === null || dependency.number === null) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "unresolved",
      raw: dependency.raw,
    };
  }

  const targetFeature = snapshot.features.find((feature) => feature.name === dependency.feature);

  if (!targetFeature) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "missing",
      raw: dependency.raw,
    };
  }

  const targetNumeric = Number.parseInt(dependency.number, 10);
  const matches = targetFeature.issues.filter((candidate) => Number.parseInt(candidate.number, 10) === targetNumeric);

  if (matches.length === 0) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "missing",
      raw: dependency.raw,
    };
  }

  if (matches.length > 1) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "ambiguous",
      raw: dependency.raw,
    };
  }

  const [targetIssue] = matches;

  if (!targetIssue) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "missing",
      raw: dependency.raw,
    };
  }

  if (dependency.target !== null && posix.basename(targetIssue.filePath) !== posix.basename(dependency.target)) {
    return {
      kind: "error",
      id: dependency.id,
      feature: dependency.feature,
      number: dependency.number,
      reason: "missing",
      raw: dependency.raw,
    };
  }

  return {
    kind: "resolved",
    issue: targetIssue,
  };
}

function collectUnsatisfiedDependencies(snapshot: TrackerSnapshot, issue: IssueRecord): IssueBlocker[] {
  const blockers: IssueBlocker[] = [];

  for (const dependency of issue.dependencies) {
    const blocker = evaluateDependency(snapshot, dependency);

    if (blocker !== null) {
      blockers.push(blocker);
    }
  }

  return blockers;
}

function evaluateDependency(snapshot: TrackerSnapshot, dependency: IssueDependency): IssueBlocker | null {
  const resolved = resolveDependency(snapshot, dependency);

  if (resolved.kind === "error") {
    return {
      id: resolved.id,
      feature: resolved.feature,
      number: resolved.number,
      title: null,
      status: null,
      reason: resolved.reason,
      raw: resolved.raw,
    };
  }

  if (resolved.issue.status === "done") {
    return null;
  }

  return {
    id: resolved.issue.id,
    feature: resolved.issue.feature,
    number: resolved.issue.number,
    title: resolved.issue.title,
    status: resolved.issue.status,
    reason: "incomplete",
    raw: dependency.raw,
  };
}
