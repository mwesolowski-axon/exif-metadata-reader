import chalk from "chalk";
import Table from "cli-table3";
import path from "node:path";
import { formatDisplayValue, groupTags } from "./tag-groups.js";
import type { MetadataResult } from "./types.js";

function renderGroup(
  group: string,
  rows: [string, unknown][],
  fullValues: boolean,
): string {
  const table = new Table({
    head: [chalk.bold("Tag"), chalk.bold("Value")],
    style: { head: [], border: [] },
    colWidths: [32, 80],
    wordWrap: true,
  });

  for (const [tag, value] of rows.sort(([a], [b]) => a.localeCompare(b))) {
    table.push([tag, formatDisplayValue(value, fullValues)]);
  }

  const divider = "─".repeat(Math.max(24, group.length + 4));
  return `${chalk.cyan(`── ${group} ${divider}`)}\n${table.toString()}`;
}

export function formatTableOutput(
  results: MetadataResult[],
  options: { fullValues?: boolean } = {},
): string {
  const fullValues = options.fullValues ?? false;
  const sections: string[] = [];

  for (const result of results) {
    if (results.length > 1) {
      sections.push(chalk.bold.white(`\n${result.fileName}`));
      if (result.fileSize !== undefined) {
        sections.push(chalk.gray(`Size: ${result.fileSize.toLocaleString()} bytes`));
      }
    }

    if (result.error) {
      sections.push(chalk.red(`Error: ${result.error}`));
      continue;
    }

    if (Object.keys(result.tags).length === 0) {
      sections.push(chalk.yellow("No metadata tags found."));
      continue;
    }

    for (const [group, rows] of groupTags(result.tags)) {
      sections.push(renderGroup(group, rows, fullValues));
    }
  }

  if (results.length === 1 && !results[0]?.error) {
    const result = results[0];
    const header = [
      chalk.bold.white(result.fileName),
    ];

    if (result.fileSize !== undefined) {
      header.push(chalk.gray(`Size: ${result.fileSize.toLocaleString()} bytes`));
    }

    sections.unshift(header.join("\n"));
  }

  return sections.join("\n\n");
}
