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

interface FeatureListJson {
  name: string;
  specPath: string;
  issues: IssueSummary[];
}

interface ListCommandJson {
  features: FeatureListJson[];
  wayfinderProjects: WayfinderProject[];
}

interface ShowCommandJson extends IssueSummary {
  content: string;
}

const USAGE = [
  "Usage:",
  "  pnpm tracker list [feature] [--json]",
  "  pnpm tracker show <feature> <NN> [--json]",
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
