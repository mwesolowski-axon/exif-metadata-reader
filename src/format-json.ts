import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { binaryDataUrl, isStructuredBinary } from "./binary-metadata.js";
import type { MetadataResult, TagValue } from "./types.js";

function exportTagValue(value: TagValue): TagValue | Record<string, unknown> {
  if (!isStructuredBinary(value)) {
    return value;
  }

  return {
    kind: value.kind,
    mimeType: value.mimeType,
    sizeBytes: value.sizeBytes,
    encoding: value.encoding,
    extension: value.extension,
    previewable: value.previewable,
    ...(value.previewable ? { dataUrl: binaryDataUrl(value) } : {}),
    data: value.data,
  };
}

function exportTags(tags: Record<string, TagValue>) {
  return Object.fromEntries(
    Object.entries(tags).map(([key, value]) => [key, exportTagValue(value)]),
  );
}

function exportRecord(result: MetadataResult) {
  return {
    fileName: result.fileName,
    ...(result.fileSize !== undefined ? { fileSize: result.fileSize } : {}),
    tags: exportTags(result.tags),
    ...(result.error ? { error: result.error } : {}),
  };
}

export function formatJsonOutput(results: MetadataResult[]): string {
  if (results.length === 1) {
    return JSON.stringify(exportRecord(results[0]), null, 2);
  }

  return JSON.stringify(results.map(exportRecord), null, 2);
}

function outputFileName(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName));
  return `${base}.metadata.json`;
}

export async function writeJsonOutput(
  results: MetadataResult[],
  outputPath: string,
): Promise<string[]> {
  const resolvedOutput = path.resolve(outputPath);
  const written: string[] = [];

  if (results.length === 1) {
    await writeFile(resolvedOutput, formatJsonOutput(results), "utf8");
    written.push(resolvedOutput);
    return written;
  }

  let outputStat;
  try {
    outputStat = await stat(resolvedOutput);
  } catch {
    outputStat = null;
  }

  const isDirectory =
    outputStat?.isDirectory() ??
    (outputPath.endsWith(path.sep) || !path.extname(resolvedOutput));

  if (isDirectory) {
    await mkdir(resolvedOutput, { recursive: true });

    for (const result of results) {
      const filePath = path.join(resolvedOutput, outputFileName(result.fileName));
      const payload = JSON.stringify(exportRecord(result), null, 2);
      await writeFile(filePath, payload, "utf8");
      written.push(filePath);
    }

    return written;
  }

  await writeFile(resolvedOutput, formatJsonOutput(results), "utf8");
  written.push(resolvedOutput);
  return written;
}
