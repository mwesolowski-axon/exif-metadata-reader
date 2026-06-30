import { stat } from "node:fs/promises";
import path from "node:path";
import { exiftool } from "exiftool-vendored";
import { structureBinaryTags } from "./binary-metadata.js";
import {
  getExifToolTagCandidates,
  isBinaryPayload,
  isBinaryPlaceholder,
  normalizeSingleValue,
} from "./serialize-value.js";
import type { ExtractOptions, MetadataResult, TagValue } from "./types.js";

function buildReadArgs(extractBinary: boolean): string[] {
  const args = ["-G", "-a", "-u", "-ee"];
  if (extractBinary) {
    args.push("-b");
  }
  return args;
}

function isEmptyValue(value: TagValue): boolean {
  return value === null || value === undefined || value === "";
}

function filterTags(
  tags: Record<string, TagValue>,
  options: ExtractOptions,
): Record<string, TagValue> {
  const filtered: Record<string, TagValue> = {};

  for (const [key, value] of Object.entries(tags)) {
    if (!options.allTags && isEmptyValue(value)) {
      continue;
    }

    if (options.groups && options.groups.length > 0) {
      const group = key.includes(":") ? key.split(":")[0] : "Other";
      const matches = options.groups.some(
        (g) => group.toLowerCase() === g.toLowerCase(),
      );
      if (!matches) {
        continue;
      }
    }

    filtered[key] = value;
  }

  return filtered;
}

function normalizeTags(raw: Record<string, unknown>): Record<string, TagValue> {
  const tags: Record<string, TagValue> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (key === "SourceFile" || key === "ExifToolVersion") {
      continue;
    }

    if (key === "errors" || key === "warnings") {
      continue;
    }

    tags[key] = normalizeSingleValue(value);
  }

  return tags;
}

function collectBinaryKeys(
  raw: Record<string, unknown>,
  tags: Record<string, TagValue>,
): Set<string> {
  const keys = new Set<string>();

  for (const [key, value] of Object.entries(raw)) {
    if (key === "SourceFile" || key === "ExifToolVersion") {
      continue;
    }
    if (isBinaryPlaceholder(value)) {
      keys.add(key);
    }
  }

  for (const [key, value] of Object.entries(tags)) {
    if (isBinaryPlaceholder(value)) {
      keys.add(key);
    }
  }

  return keys;
}

async function replaceBinaryTags(
  filePath: string,
  raw: Record<string, unknown>,
  tags: Record<string, TagValue>,
): Promise<Record<string, TagValue>> {
  const updated: Record<string, TagValue> = { ...tags };
  const keys = collectBinaryKeys(raw, tags);

  for (const key of keys) {
    if (isBinaryPayload(updated[key])) {
      continue;
    }

    let extracted = false;
    for (const tagName of getExifToolTagCandidates(key)) {
      try {
        const buffer = await exiftool.extractBinaryTagToBuffer(
          tagName,
          filePath,
        );
        updated[key] = `base64:${buffer.toString("base64")}`;
        extracted = true;
        break;
      } catch {
        // Try the next tag name variant.
      }
    }

    void extracted;
  }

  return updated;
}

export async function extractMetadata(
  filePath: string,
  options: ExtractOptions = {},
  displayName?: string,
): Promise<MetadataResult> {
  const resolvedPath = path.resolve(filePath);
  const extractBinary = options.extractBinary === true;

  try {
    const fileStat = await stat(resolvedPath);
    if (!fileStat.isFile()) {
      return {
        fileName: displayName ?? resolvedPath,
        tags: {},
        error: `Not a file: ${displayName ?? resolvedPath}`,
      };
    }

    const readArgs = buildReadArgs(extractBinary);
    const raw = extractBinary
      ? ((await exiftool.readRaw(resolvedPath, readArgs)) as Record<
          string,
          unknown
        >)
      : ((await exiftool.read(resolvedPath, readArgs)) as Record<
          string,
          unknown
        >);

    let tags = normalizeTags(raw);

    if (extractBinary) {
      tags = await replaceBinaryTags(resolvedPath, raw, tags);
    }

    tags = structureBinaryTags(tags);
    tags = filterTags(tags, options);

    return {
      fileName: displayName ?? resolvedPath,
      fileSize: fileStat.size,
      tags,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      fileName: displayName ?? resolvedPath,
      tags: {},
      error: message,
    };
  }
}

export async function shutdownExifTool(): Promise<void> {
  await exiftool.end();
}
