import type { MetadataResult } from "./types.js";
import { serializeExifValue } from "./serialize-value.js";

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatTagRow(group: string, tag: string, value: unknown): string {
  const text = serializeExifValue(value);
  return [escapeCsv(group), escapeCsv(tag), escapeCsv(text)].join(",");
}

export function formatCsvOutput(results: MetadataResult[]): string {
  const lines: string[] = ["Group,Tag,Value"];

  for (const result of results) {
    if (results.length > 1 && lines.length > 1) {
      lines.push("");
    }

    if (result.error) {
      lines.push(formatTagRow("Error", "Message", result.error));
      continue;
    }

    for (const [tagName, value] of Object.entries(result.tags)) {
      const colonIndex = tagName.indexOf(":");
      const group = colonIndex === -1 ? "Other" : tagName.slice(0, colonIndex);
      const tag = colonIndex === -1 ? tagName : tagName.slice(colonIndex + 1);
      lines.push(formatTagRow(group, tag, value));
    }
  }

  return `${lines.join("\n")}\n`;
}

export function csvDownloadName(results: MetadataResult[]): string {
  if (results.length === 1) {
    const name = results[0].fileName;
    const base = name.replace(/[\\/]/g, "_").replace(/\.[^.]+$/, "");
    return `${base}.metadata.csv`;
  }

  return "metadata-export.csv";
}
