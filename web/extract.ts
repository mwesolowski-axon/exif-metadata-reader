import { parseMetadata } from "@uswriting/exiftool";
import { structureBinaryTags } from "../src/binary-metadata.js";
import {
  isBinaryPlaceholder,
  normalizeSingleValue,
} from "../src/serialize-value.js";
import type { ExtractOptions, MetadataResult, TagValue } from "../src/types.js";

type JsonRecord = Record<string, unknown>;

function loadZeroperlWasm(_url?: string): Promise<Response> {
  return fetch(new URL("zeroperl.wasm", window.location.href));
}

function buildReadArgs(extractBinary: boolean): string[] {
  const args = ["-G", "-a", "-u", "-ee", "-json", "-n"];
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
        (entry) => group.toLowerCase() === entry.toLowerCase(),
      );
      if (!matches) {
        continue;
      }
    }

    filtered[key] = value;
  }

  return filtered;
}

function normalizeTags(raw: JsonRecord): Record<string, TagValue> {
  const tags: Record<string, TagValue> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (
      key === "SourceFile" ||
      key === "ExifToolVersion" ||
      key === "errors" ||
      key === "warnings"
    ) {
      continue;
    }

    tags[key] = normalizeSingleValue(value);
  }

  return tags;
}

function looksLikeBase64(value: string): boolean {
  if (value.length < 16 || value.length % 4 !== 0) {
    return false;
  }

  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(value)) {
    return false;
  }

  try {
    atob(value.replace(/\s+/g, ""));
    return true;
  } catch {
    return false;
  }
}

function promoteBinaryValues(
  tags: Record<string, TagValue>,
  extractBinary: boolean,
): Record<string, TagValue> {
  if (!extractBinary) {
    return tags;
  }

  const updated: Record<string, TagValue> = { ...tags };

  for (const [key, value] of Object.entries(updated)) {
    if (typeof value !== "string") {
      continue;
    }

    if (value.startsWith("base64:") || isBinaryPlaceholder(value)) {
      continue;
    }

    if (looksLikeBase64(value)) {
      updated[key] = `base64:${value.replace(/\s+/g, "")}`;
    }
  }

  return updated;
}

export async function extractFileMetadata(
  file: File,
  options: ExtractOptions = {},
): Promise<MetadataResult> {
  const displayName = file.webkitRelativePath || file.name;
  const extractBinary = options.extractBinary === true;

  try {
    const result = await parseMetadata(file, {
      args: buildReadArgs(extractBinary),
      fetch: loadZeroperlWasm,
      transform: (data) => JSON.parse(data) as JsonRecord[],
    });

    if (!result.success) {
      return {
        fileName: displayName,
        tags: {},
        error: result.error,
      };
    }

    const records = result.data;
    if (!records || records.length === 0) {
      return {
        fileName: displayName,
        fileSize: file.size,
        tags: {},
      };
    }

    let tags = normalizeTags(records[0] ?? {});
    tags = promoteBinaryValues(tags, extractBinary);
    tags = structureBinaryTags(tags);
    tags = filterTags(tags, options);

    return {
      fileName: displayName,
      fileSize: file.size,
      tags,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      fileName: displayName,
      tags: {},
      error: message,
    };
  }
}

export async function extractFilesMetadata(
  files: File[],
  options: ExtractOptions = {},
  onProgress?: (completed: number, total: number, fileName: string) => void,
): Promise<MetadataResult[]> {
  const results: MetadataResult[] = [];

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (onProgress) {
      onProgress(index, files.length, file.webkitRelativePath || file.name);
    }

    results.push(await extractFileMetadata(file, options));
  }

  if (onProgress && files.length > 0) {
    const last = files[files.length - 1];
    onProgress(files.length, files.length, last.webkitRelativePath || last.name);
  }

  return results;
}
