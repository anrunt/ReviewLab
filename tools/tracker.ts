import { parseArgs } from "node:util";
import {
  discoverTracker,
  findFeature,
  findIssue,
  toIssueSummary,
  TrackerError,
  type FeatureTracker,
  type IssueDependency,
  type IssueRecord,
  type IssueSummary,
  type WayfinderProject,
} from "./tracker/reader.js";
import {
  evaluateReadiness,
  type BlockedIssue,
  type FeatureReadiness,
  type IssueBlocker,
} from "./tracker/readiness.js";
import { validateTracker, type TrackerValidationReport } from "./tracker/validate.js";

interface FeatureListJson {
  name: string;
  specPath: string;
  issues: IssueSummary[];
}

interface ListCommandJson {
  features: FeatureListJson[];
  wayfinderProjects: WayfinderProject[];
}

interface ReadyCommandJson {
  features: FeatureListJson[];
}

interface BlockedFeatureJson {
  name: string;
  specPath: string;
  issues: BlockedIssue[];
}

interface BlockedCommandJson {
  features: BlockedFeatureJson[];
}

interface ShowCommandJson extends IssueSummary {
  content: string;
}

const USAGE = [
  "Usage:",
  "  pnpm tracker list [feature] [--json]",
  "  pnpm tracker show <feature> <NN> [--json]",
  "  pnpm tracker ready [feature] [--json]",
  "  pnpm tracker blocked [feature] [--json]",
  "  pnpm tracker validate [--json]",
].join("\n");

process.exitCode = main(process.argv.slice(2), process.cwd());

function main(args: string[], repoRoot: string): number {
  let json = false;
  let help = false;
  let positionals: string[];

  try {
    const parsed = parseArgs({
      args,
      allowPositionals: true,
      strict: true,
      options: {
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });

    json = parsed.values.json;
    help = parsed.values.help;
    positionals = parsed.positionals;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    console.error(`${message}\n${USAGE}`);

    return 1;
  }

  if (help) {
    console.log(USAGE);

    return 0;
  }

  const [command, ...rest] = positionals;

  if (!command) {
    console.error(USAGE);

    return 1;
  }

  try {
    if (command === "list") {
      return runListCommand(repoRoot, rest, json);
    }

    if (command === "show") {
      return runShowCommand(repoRoot, rest, json);
    }

    if (command === "ready") {
      return runReadyCommand(repoRoot, rest, json);
    }

    if (command === "blocked") {
      return runBlockedCommand(repoRoot, rest, json);
    }

    if (command === "validate") {
      return runValidateCommand(repoRoot, rest, json);
    }

    console.error(`Unknown command "${command}".\n${USAGE}`);

    return 1;
  } catch (error) {
    if (error instanceof TrackerError) {
      console.error(error.message);

      return 1;
    }

    throw error;
  }
}

function runListCommand(repoRoot: string, args: string[], json: boolean): number {
  if (args.length > 1) {
    console.error("Usage: pnpm tracker list [feature] [--json]");

    return 1;
  }

  const snapshot = discoverTracker(repoRoot);
  const [featureName] = args;
  const selectedFeatures = featureName === undefined ? snapshot.features : [findFeature(snapshot, featureName)];
  const wayfinderProjects = featureName === undefined ? snapshot.wayfinderProjects : [];

  if (json) {
    const payload: ListCommandJson = {
      features: selectedFeatures.map(toFeatureListJson),
      wayfinderProjects,
    };

    console.log(JSON.stringify(payload, null, 2));

    return 0;
  }

  console.log(formatListText(selectedFeatures, wayfinderProjects));

  return 0;
}

function runShowCommand(repoRoot: string, args: string[], json: boolean): number {
  if (args.length !== 2) {
    console.error("Usage: pnpm tracker show <feature> <NN> [--json]");

    return 1;
  }

  const [featureName, issueNumber] = args;

  if (featureName === undefined || issueNumber === undefined) {
    console.error("Usage: pnpm tracker show <feature> <NN> [--json]");

    return 1;
  }

  const snapshot = discoverTracker(repoRoot);
  const issue = findIssue(snapshot, featureName, issueNumber);

  if (json) {
    const payload: ShowCommandJson = {
      ...toIssueSummary(issue),
      content: issue.content,
    };

    console.log(JSON.stringify(payload, null, 2));

    return 0;
  }

  console.log(formatShowText(issue));

  return 0;
}

function runReadyCommand(repoRoot: string, args: string[], json: boolean): number {
  if (args.length > 1) {
    console.error("Usage: pnpm tracker ready [feature] [--json]");

    return 1;
  }

  const snapshot = discoverTracker(repoRoot);
  const [featureName] = args;
  const selectedFeatures = featureName === undefined ? snapshot.features : [findFeature(snapshot, featureName)];
  const readiness = evaluateReadiness(snapshot, selectedFeatures);

  if (json) {
    const payload: ReadyCommandJson = {
      features: readiness.map((feature) => ({
        name: feature.name,
        specPath: feature.specPath,
        issues: feature.ready,
      })),
    };

    console.log(JSON.stringify(payload, null, 2));

    return 0;
  }

  console.log(formatReadyText(readiness));

  return 0;
}

function runBlockedCommand(repoRoot: string, args: string[], json: boolean): number {
  if (args.length > 1) {
    console.error("Usage: pnpm tracker blocked [feature] [--json]");

    return 1;
  }

  const snapshot = discoverTracker(repoRoot);
  const [featureName] = args;
  const selectedFeatures = featureName === undefined ? snapshot.features : [findFeature(snapshot, featureName)];
  const readiness = evaluateReadiness(snapshot, selectedFeatures);

  if (json) {
    const payload: BlockedCommandJson = {
      features: readiness.map((feature) => ({
        name: feature.name,
        specPath: feature.specPath,
        issues: feature.blocked,
      })),
    };

    console.log(JSON.stringify(payload, null, 2));

    return 0;
  }

  console.log(formatBlockedText(readiness));

  return 0;
}

function runValidateCommand(repoRoot: string, args: string[], json: boolean): number {
  if (args.length > 0) {
    console.error("Usage: pnpm tracker validate [--json]");

    return 1;
  }

  const snapshot = discoverTracker(repoRoot);
  const report = validateTracker(snapshot);

  if (json) {
    console.log(JSON.stringify(report, null, 2));

    return report.valid ? 0 : 1;
  }

  const text = formatValidateText(report);

  if (report.valid) {
    console.log(text);

    return 0;
  }

  console.error(text);

  return 1;
}

function toFeatureListJson(feature: FeatureTracker): FeatureListJson {
  return {
    name: feature.name,
    specPath: feature.specPath,
    issues: feature.issues.map(toIssueSummary),
  };
}

function formatListText(features: FeatureTracker[], wayfinderProjects: WayfinderProject[]): string {
  const sections: string[] = [];

  if (features.length === 0) {
    sections.push("No features found.");
  }

  for (const feature of features) {
    const countLabel = feature.issues.length === 1 ? "1 issue" : `${feature.issues.length} issues`;
    const lines = [`${feature.name} (${countLabel}, spec: ${feature.specPath})`];

    for (const issue of feature.issues) {
      const status = issue.status ?? "(missing status)";
      const stagePart = issue.stage ? ` (${issue.stage})` : "";
      const dependenciesPart = formatDependencies(issue.feature, issue.dependencies);

      lines.push(`  ${issue.number}  ${status.padEnd(15)}  ${issue.title}${stagePart}  [blocked by: ${dependenciesPart}]`);
    }

    sections.push(lines.join("\n"));
  }

  if (wayfinderProjects.length > 0) {
    const names = wayfinderProjects.map((project) => project.name).join(", ");

    sections.push(`Excluded /wayfinder projects: ${names}`);
  }

  return sections.join("\n\n");
}

function formatReadyText(readiness: FeatureReadiness[]): string {
  if (readiness.length === 0) {
    return "No features found.";
  }

  const sections: string[] = [];

  for (const feature of readiness) {
    const lines = [`${feature.name} (${feature.ready.length} ready, spec: ${feature.specPath})`];

    if (feature.ready.length === 0) {
      lines.push("  (none)");
    }

    for (const issue of feature.ready) {
      const stagePart = issue.stage ? ` (${issue.stage})` : "";

      lines.push(`  ${issue.number}  ${issue.status ?? "(missing status)"}  ${issue.title}${stagePart}`);
    }

    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
}

function formatBlockedText(readiness: FeatureReadiness[]): string {
  if (readiness.length === 0) {
    return "No features found.";
  }

  const sections: string[] = [];

  for (const feature of readiness) {
    const lines = [`${feature.name} (${feature.blocked.length} blocked, spec: ${feature.specPath})`];

    if (feature.blocked.length === 0) {
      lines.push("  (none)");
    }

    for (const issue of feature.blocked) {
      const stagePart = issue.stage ? ` (${issue.stage})` : "";

      lines.push(`  ${issue.number}  ${issue.status ?? "(missing status)"}  ${issue.title}${stagePart}`);
      lines.push("    blocked by:");

      for (const blocker of issue.blockers) {
        lines.push(`      - ${formatBlocker(issue.feature, blocker)}`);
      }
    }

    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
}

function formatBlocker(currentFeature: string, blocker: IssueBlocker): string {
  const reference =
    blocker.feature === currentFeature && blocker.number !== null
      ? blocker.number
      : (blocker.id ?? blocker.number);

  if (blocker.reason === "incomplete") {
    const status = blocker.status ?? "missing status";
    const title = blocker.title ?? "(missing title)";

    return `${reference ?? blocker.raw} [${status}] ${title}`;
  }

  if (reference !== null) {
    return `${reference} [${blocker.reason}] (${blocker.raw})`;
  }

  return `[${blocker.reason}] ${blocker.raw}`;
}

function formatShowText(issue: IssueRecord): string {
  const lines = [
    `Feature: ${issue.feature}`,
    `Issue: ${issue.number}`,
    `ID: ${issue.id}`,
    `Title: ${issue.title}`,
    `Status: ${issue.status ?? "(missing status)"}`,
  ];

  if (issue.stage !== null) {
    lines.push(`Stage: ${issue.stage}`);
  }

  lines.push(
    `Spec: ${issue.specPath}`,
    `File: ${issue.filePath}`,
    `Dependencies: ${formatDependencies(issue.feature, issue.dependencies)}`,
    "",
    "---",
    "",
    issue.content.trimEnd(),
  );

  return lines.join("\n");
}

function formatDependencies(currentFeature: string, dependencies: IssueDependency[]): string {
  if (dependencies.length === 0) {
    return "none";
  }

  return dependencies
    .map((dependency) => {
      if (dependency.feature === currentFeature && dependency.number !== null) {
        return dependency.number;
      }

      if (dependency.id !== null) {
        return dependency.id;
      }

      return dependency.raw;
    })
    .join(", ");
}

function formatValidateText(report: TrackerValidationReport): string {
  const featureLabel = report.featuresChecked === 1 ? "1 feature" : `${report.featuresChecked} features`;
  const issueLabel = report.issuesChecked === 1 ? "1 issue" : `${report.issuesChecked} issues`;

  if (report.valid) {
    return `Tracker is valid (${featureLabel}, ${issueLabel} checked).`;
  }

  const errorLabel = report.errors.length === 1 ? "1 error" : `${report.errors.length} errors`;
  const lines = [`Tracker validation failed with ${errorLabel} (${featureLabel}, ${issueLabel} checked):`];

  for (const error of report.errors) {
    lines.push(`  - [${error.code}] ${error.sourceId} (${error.filePath}): ${error.message}`);
  }

  return lines.join("\n");
}
