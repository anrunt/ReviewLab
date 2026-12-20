import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";

export interface IssueDependency {
  id: string | null;
  feature: string | null;
  number: string | null;
  label: string | null;
  target: string | null;
  raw: string;
}

export interface IssueSummary {
  id: string;
  feature: string;
  number: string;
  title: string;
  status: string | null;
  stage: string | null;
  dependencies: IssueDependency[];
  specPath: string;
  filePath: string;
}

export interface IssueRecord extends IssueSummary {
  headingNumber: string | null;
  slug: string;
  content: string;
}

export interface FeatureTracker {
  name: string;
  specPath: string;
  issues: IssueRecord[];
}

export interface WayfinderProject {
  name: string;
  mapPath: string;
}

export interface TrackerSnapshot {
  features: FeatureTracker[];
  wayfinderProjects: WayfinderProject[];
}

export class TrackerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrackerError";
  }
}

export function discoverTracker(repoRoot: string): TrackerSnapshot {
  const trackerDir = join(repoRoot, ".scratch");

  if (!isRealDirectory(trackerDir)) {
    throw new TrackerError(`Tracker directory not found: ${trackerDir}`);
  }

  const entries = readdirSync(trackerDir, { withFileTypes: true }).sort((left, right) =>
    compareStrings(left.name, right.name),
  );

  const features: FeatureTracker[] = [];
  const wayfinderProjects: WayfinderProject[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const entryDir = join(trackerDir, entry.name);
    const mapFile = join(entryDir, "map.md");

    if (isRealFile(mapFile)) {
      wayfinderProjects.push({
        name: entry.name,
        mapPath: toRepoRelativePosixPath(repoRoot, mapFile),
      });

      continue;
    }

    const specFile = join(entryDir, "spec.md");
    const issuesDir = join(entryDir, "issues");

    if (!isRealFile(specFile) || !isRealDirectory(issuesDir)) {
      continue;
    }

    const specPath = toRepoRelativePosixPath(repoRoot, specFile);
    const issues = readFeatureIssues(repoRoot, entry.name, specPath, issuesDir);

    features.push({
      name: entry.name,
      specPath,
      issues,
    });
  }

  return { features, wayfinderProjects };
}

export function findFeature(snapshot: TrackerSnapshot, featureName: string): FeatureTracker {
  const matched = snapshot.features.find((feature) => feature.name === featureName);

  if (matched) {
    return matched;
  }

  const wayfinder = snapshot.wayfinderProjects.find((project) => project.name === featureName);

  if (wayfinder) {
    throw new TrackerError(
      `Feature "${featureName}" uses the /wayfinder layout (${wayfinder.mapPath}) and is not a standard issue feature.`,
    );
  }

  const available = snapshot.features.map((feature) => feature.name);
  const suffix = available.length > 0 ? ` Available features: ${available.join(", ")}.` : " No features detected.";

  throw new TrackerError(`Unknown feature "${featureName}".${suffix}`);
}

export function findIssue(snapshot: TrackerSnapshot, featureName: string, issueNumber: string): IssueRecord {
  const feature = findFeature(snapshot, featureName);

  if (!/^\d+$/.test(issueNumber)) {
    throw new TrackerError(`Invalid issue number "${issueNumber}". Expected digits such as 08.`);
  }

  const targetNumeric = Number.parseInt(issueNumber, 10);
  const matches = feature.issues.filter((issue) => Number.parseInt(issue.number, 10) === targetNumeric);

  if (matches.length === 0) {
    throw new TrackerError(`Issue ${issueNumber} was not found in feature "${feature.name}".`);
  }

  if (matches.length > 1) {
    const paths = matches.map((issue) => issue.filePath).join(", ");

    throw new TrackerError(`Ambiguous issue number ${issueNumber} in feature "${feature.name}": ${paths}.`);
  }

  const [match] = matches;

  if (!match) {
    throw new TrackerError(`Issue ${issueNumber} was not found in feature "${feature.name}".`);
  }

  return match;
}

export function toIssueSummary(issue: IssueRecord): IssueSummary {
  return {
    id: issue.id,
    feature: issue.feature,
    number: issue.number,
    title: issue.title,
    status: issue.status,
    stage: issue.stage,
    dependencies: issue.dependencies,
    specPath: issue.specPath,
    filePath: issue.filePath,
  };
}

export function parseDependencyTarget(featureName: string, target: string): { feature: string; number: string } | null {
  const localMatch = /^(?:\.\/)?(\d+)-[^/]+\.md$/.exec(target);

  if (localMatch && localMatch[1] !== undefined) {
    return {
      feature: featureName,
      number: localMatch[1],
    };
  }

  const crossFeatureMatch = /^\.\.\/\.\.\/([^/]+)\/issues\/(\d+)-[^/]+\.md$/.exec(target);

  if (crossFeatureMatch && crossFeatureMatch[1] !== undefined && crossFeatureMatch[2] !== undefined) {
    return {
      feature: crossFeatureMatch[1],
      number: crossFeatureMatch[2],
    };
  }

  return null;
}

function readFeatureIssues(
  repoRoot: string,
  featureName: string,
  specPath: string,
  issuesDir: string,
): IssueRecord[] {
  const entries = readdirSync(issuesDir, { withFileTypes: true }).sort((left, right) =>
    compareStrings(left.name, right.name),
  );

  const issues: IssueRecord[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }

    const filenameMatch = /^(\d+)-(.+)\.md$/.exec(entry.name);

    if (!filenameMatch) {
      continue;
    }

    const fileNumber = filenameMatch[1];
    const slug = filenameMatch[2];

    if (fileNumber === undefined || slug === undefined) {
      continue;
    }

    const absPath = join(issuesDir, entry.name);
    const content = readFileSync(absPath, "utf8");
    const filePath = toRepoRelativePosixPath(repoRoot, absPath);
    const metadata = parseIssueMetadata(featureName, content);

    issues.push({
      id: `${featureName}/${fileNumber}`,
      feature: featureName,
      number: fileNumber,
      headingNumber: metadata.headingNumber,
      slug,
      title: metadata.title,
      status: metadata.status,
      stage: metadata.stage,
      dependencies: metadata.dependencies,
      specPath,
      filePath,
      content,
    });
  }

  issues.sort(compareIssues);

  return issues;
}

function parseIssueMetadata(featureName: string, content: string) {
  const lines = content.split(/\r?\n/);
  let headingNumber: string | null = null;
  let title = "";
  let hasTitle = false;
  let status: string | null = null;
  let stage: string | null = null;
  let dependencies: IssueDependency[] = [];
  let hasDependencies = false;

  for (const line of lines) {
    if (line.startsWith("## ")) {
      break;
    }

    if (!hasTitle && line.startsWith("# ")) {
      const numberedHeading = /^#\s+(\d+)\s*:\s*(.+)$/.exec(line);

      if (numberedHeading && numberedHeading[1] !== undefined && numberedHeading[2] !== undefined) {
        headingNumber = numberedHeading[1];
        title = numberedHeading[2].trim();
      } else {
        title = line.slice(2).trim();
      }

      hasTitle = true;

      continue;
    }

    if (status === null) {
      const statusMatch = /^Status:\s*(.*)$/.exec(line);

      if (statusMatch && statusMatch[1] !== undefined) {
        const trimmedStatus = statusMatch[1].trim();

        status = trimmedStatus.length > 0 ? trimmedStatus : null;

        continue;
      }
    }

    if (stage === null) {
      const stageMatch = /^\*\*Etap\s+(\d+)\*\*(?:\s*[—–-]\s*(.+))?$/.exec(line);

      if (stageMatch && stageMatch[1] !== undefined) {
        const stageDescription = stageMatch[2]?.trim();

        stage = stageDescription ? `Etap ${stageMatch[1]} — ${stageDescription}` : `Etap ${stageMatch[1]}`;

        continue;
      }
    }

    if (!hasDependencies) {
      const blockedMatch = /^(?:\*\*Blocked by:\*\*|\*\*Blocked by\*\*:|Blocked by:)\s*(.*)$/i.exec(line);

      if (blockedMatch && blockedMatch[1] !== undefined) {
        dependencies = parseDependencies(featureName, blockedMatch[1]);
        hasDependencies = true;
      }
    }
  }

  return {
    headingNumber,
    title,
    status,
    stage,
    dependencies,
  };
}

function parseDependencies(featureName: string, rawValue: string): IssueDependency[] {
  const trimmed = rawValue.trim();

  if (
    trimmed.length === 0 ||
    /^(?:none|brak)(?:\s*\([^)]*\))?\.?$/i.test(trimmed) ||
    /^[-—–]$/.test(trimmed)
  ) {
    return [];
  }

  const items = splitDependencyItems(trimmed);
  const dependencies: IssueDependency[] = [];

  for (const item of items) {
    dependencies.push(parseSingleDependency(featureName, item));
  }

  return dependencies;
}

function splitDependencyItems(value: string): string[] {
  const items: string[] = [];
  let current = "";
  let bracketDepth = 0;
  let parenDepth = 0;

  for (const char of value) {
    if (char === "[") {
      bracketDepth++;
    } else if (char === "]" && bracketDepth > 0) {
      bracketDepth--;
    } else if (char === "(" && bracketDepth === 0) {
      parenDepth++;
    } else if (char === ")" && parenDepth > 0) {
      parenDepth--;
    } else if (char === "," && bracketDepth === 0 && parenDepth === 0) {
      const trimmed = current.trim();

      if (trimmed.length > 0) {
        items.push(trimmed);
      }

      current = "";

      continue;
    }

    current += char;
  }

  const tail = current.trim();

  if (tail.length > 0) {
    items.push(tail);
  }

  return items;
}

function parseSingleDependency(featureName: string, rawItem: string): IssueDependency {
  const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(rawItem);

  if (linkMatch && linkMatch[1] !== undefined && linkMatch[2] !== undefined) {
    const label = linkMatch[1].trim();
    const target = linkMatch[2].trim();
    const labelNumber = /^(\d+)\b/.exec(label)?.[1] ?? null;
    const resolvedTarget = parseDependencyTarget(featureName, target);

    const hasConflict =
      labelNumber !== null &&
      resolvedTarget !== null &&
      Number.parseInt(labelNumber, 10) !== Number.parseInt(resolvedTarget.number, 10);

    if (resolvedTarget && !hasConflict) {
      return {
        id: `${resolvedTarget.feature}/${resolvedTarget.number}`,
        feature: resolvedTarget.feature,
        number: resolvedTarget.number,
        label,
        target,
        raw: rawItem,
      };
    }

    return {
      id: null,
      feature: null,
      number: labelNumber,
      label,
      target,
      raw: rawItem,
    };
  }

  const bareNumberMatch = /^(\d+)$/.exec(rawItem);

  if (bareNumberMatch && bareNumberMatch[1] !== undefined) {
    const number = bareNumberMatch[1];

    return {
      id: `${featureName}/${number}`,
      feature: featureName,
      number,
      label: null,
      target: null,
      raw: rawItem,
    };
  }

  const qualifiedMatch = /^([A-Za-z0-9][A-Za-z0-9._-]*)\/(\d+)$/.exec(rawItem);

  if (qualifiedMatch && qualifiedMatch[1] !== undefined && qualifiedMatch[2] !== undefined) {
    const targetFeature = qualifiedMatch[1];
    const number = qualifiedMatch[2];

    return {
      id: `${targetFeature}/${number}`,
      feature: targetFeature,
      number,
      label: null,
      target: null,
      raw: rawItem,
    };
  }

  return {
    id: null,
    feature: null,
    number: null,
    label: null,
    target: null,
    raw: rawItem,
  };
}

function compareIssues(left: IssueRecord, right: IssueRecord): number {
  const numberDiff = Number.parseInt(left.number, 10) - Number.parseInt(right.number, 10);

  if (numberDiff !== 0) {
    return numberDiff;
  }

  return compareStrings(left.filePath, right.filePath);
}

function compareStrings(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

function isRealDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isRealFile(path: string): boolean {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

function toRepoRelativePosixPath(repoRoot: string, absolutePath: string): string {
  return relative(repoRoot, absolutePath).split(sep).join(posix.sep);
}
