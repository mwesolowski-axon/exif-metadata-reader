import { extractMetadata } from "./extract.js";
import { formatCsvOutput } from "./format-csv.js";
import { formatJsonOutput } from "./format-json.js";
import { formatTableOutput } from "./format-table.js";
import { formatTableHtml } from "./format-table-html.js";
import type {
  ExtractOptions,
  MetadataResult,
  OutputFormat,
} from "./types.js";

export interface FileInput {
  path: string;
  displayName?: string;
}

export interface ExtractionOutput {
  results: MetadataResult[];
  json?: string;
  table?: string;
  tableHtml?: string;
  csv?: string;
}

export async function extractFromFiles(
  files: string[] | FileInput[],
  options: ExtractOptions & {
    format?: OutputFormat | "csv";
    fullValues?: boolean;
  } = {},
): Promise<ExtractionOutput> {
  const results: MetadataResult[] = [];

  for (const file of files) {
    if (typeof file === "string") {
      results.push(await extractMetadata(file, options));
      continue;
    }

    results.push(
      await extractMetadata(file.path, options, file.displayName ?? file.path),
    );
  }

  const format = options.format ?? "table";
  const output: ExtractionOutput = { results };

  if (format === "json" || format === "both") {
    output.json = formatJsonOutput(results);
  }

  if (format === "table" || format === "both") {
    output.table = formatTableOutput(results, {
      fullValues: options.fullValues,
    });
    output.tableHtml = formatTableHtml(results, {
      fullValues: options.fullValues,
    });
  }

  if (format === "csv") {
    output.csv = formatCsvOutput(results);
  }

  return output;
}
