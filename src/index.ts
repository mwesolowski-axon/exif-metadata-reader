#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectInputFiles } from "./collect-paths.js";
import { shutdownExifTool } from "./extract.js";
import { writeJsonOutput } from "./format-json.js";
import { formatCsvOutput } from "./format-csv.js";
import { extractFromFiles } from "./run-extraction.js";
import type { CliOptions, OutputFormat } from "./types.js";

const program = new Command();

async function runExtraction(
  filePaths: string[],
  options: CliOptions,
): Promise<number> {
  const output = await extractFromFiles(filePaths, {
    allTags: options.allTags,
    groups: options.groups,
    format: options.format,
    fullValues: options.fullValues,
    extractBinary: options.extractBinary,
  });

  const errors = output.results.filter((result) => result.error);
  const showTable = options.format === "table" || options.format === "both";
  const showJson =
    options.format === "json" || options.format === "both";
  const showCsv = options.format === "csv";

  if (options.output && (showJson || showCsv)) {
    if (showJson && output.json) {
      await writeJsonOutput(output.results, options.output);
      console.error(chalk.gray(`Wrote JSON to ${options.output}`));
    }

    if (showCsv) {
      const csvPath = options.output.endsWith(".csv")
        ? options.output
        : `${options.output.replace(/[\\/]$/, "")}.csv`;
      const { writeFile } = await import("node:fs/promises");
      await writeFile(csvPath, formatCsvOutput(output.results), "utf8");
      console.error(chalk.gray(`Wrote CSV to ${csvPath}`));
    }
  } else {
    if (showJson && output.json) {
      console.log(output.json);
    }

    if (showCsv) {
      console.log(formatCsvOutput(output.results));
    }
  }

  if (showTable && output.table) {
    console.log(output.table);
  }

  if (errors.length > 0 && filePaths.length === 1) {
    return 1;
  }

  if (errors.length === filePaths.length) {
    return 1;
  }

  return 0;
}

function parseGroups(value: string): string[] {
  return value
    .split(",")
    .map((group) => group.trim())
    .filter(Boolean);
}

program
  .name("exif-extract")
  .description("Extract all metadata from files using ExifTool")
  .version("1.0.0")
  .argument("<paths...>", "One or more files or directories to inspect")
  .option(
    "-f, --format <format>",
    "Output format: json, table, both, or csv",
    "table",
  )
  .option("-o, --output <path>", "Write JSON or CSV output to a file or directory")
  .option("-r, --recursive", "Recursively scan directories", false)
  .option(
    "-g, --groups <groups>",
    "Comma-separated tag groups to include (e.g. GPS,EXIF,QuickTime)",
    parseGroups,
  )
  .option("--all-tags", "Include empty/null tags", false)
  .option(
    "-b, --binary",
    "Extract binary metadata blocks (thumbnails, preview images, etc.)",
    false,
  )
  .option("--full-values", "Do not truncate long values in table output", false)
  .action(async (paths: string[], options) => {
    const format = options.format as OutputFormat;
    if (!["json", "table", "both", "csv"].includes(format)) {
      console.error(chalk.red(`Invalid format: ${options.format}`));
      process.exitCode = 1;
      return;
    }

    if (options.output && format === "table") {
      console.error(
        chalk.yellow(
          "Note: --output only writes JSON or CSV. Use --format json, csv, or both.",
        ),
      );
    }

    let filePaths: string[];
    try {
      filePaths = await collectInputFiles(paths, options.recursive);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(chalk.red(message));
      process.exitCode = 1;
      return;
    }

    if (filePaths.length === 0) {
      console.error(chalk.red("No files found to process."));
      process.exitCode = 1;
      return;
    }

    const cliOptions: CliOptions = {
      format,
      output: options.output,
      recursive: options.recursive,
      groups: options.groups,
      allTags: options.allTags,
      extractBinary: options.binary,
      fullValues: options.fullValues,
    };

    process.exitCode = await runExtraction(filePaths, cliOptions);
  });

async function shutdown(): Promise<void> {
  try {
    await shutdownExifTool();
  } catch {
    // Ignore shutdown errors.
  }
}

process.on("SIGINT", async () => {
  await shutdown();
  process.exit(130);
});

process.on("SIGTERM", async () => {
  await shutdown();
  process.exit(143);
});

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  program
    .parseAsync(process.argv)
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(chalk.red(message));
      process.exitCode = 1;
    })
    .finally(async () => {
      await shutdown();
    });
}

export async function extractFromPaths(
  paths: string[],
  options: Partial<CliOptions> = {},
): Promise<void> {
  const filePaths = await collectInputFiles(paths, options.recursive ?? false);
  process.exitCode = await runExtraction(filePaths, {
    format: options.format ?? "table",
    output: options.output,
    recursive: options.recursive,
    groups: options.groups,
    allTags: options.allTags,
    extractBinary: options.extractBinary,
    fullValues: options.fullValues,
  });
}
