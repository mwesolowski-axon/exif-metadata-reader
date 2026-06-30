import { isStructuredBinary, summarizeBinary } from "./binary-metadata.js";
import type { TagValue } from "./types.js";

const BINARY_PLACEHOLDER_RE =
  /\(Binary data \d+ bytes, use -b option to extract\)/i;

function isBinaryFieldLike(value: object): boolean {
  const record = value as Record<string, unknown>;
  return record._ctor === "BinaryField";
}

export function isBinaryPlaceholder(value: unknown): boolean {
  if (typeof value === "string") {
    return BINARY_PLACEHOLDER_RE.test(value);
  }

  if (typeof value === "object" && value !== null) {
    if (isBinaryFieldLike(value)) {
      return true;
    }

    const record = value as Record<string, unknown>;
    if (
      typeof record.rawValue === "string" &&
      BINARY_PLACEHOLDER_RE.test(record.rawValue)
    ) {
      return true;
    }
  }

  return false;
}

export function isBinaryPayload(value: unknown): boolean {
  return typeof value === "string" && value.startsWith("base64:");
}

export function serializeExifValue(value: unknown, depth = 0): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (value instanceof Uint8Array) {
    return `base64:${bytesToBase64(value)}`;
  }

  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
    return `base64:${value.toString("base64")}`;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => serializeExifValue(item, depth + 1))
      .filter(Boolean)
      .join("; ");
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;

    if (isStructuredBinary(value)) {
      return summarizeBinary(value);
    }

    if (typeof record.rawValue === "string") {
      return record.rawValue;
    }

    if (
      typeof record.rawValue === "number" ||
      typeof record.rawValue === "boolean"
    ) {
      return String(record.rawValue);
    }

    if (typeof record.toString === "function" && record.toString !== Object.prototype.toString) {
      const text = record.toString();
      if (text && text !== "[object Object]") {
        return text;
      }
    }

    if (typeof record.toJSON === "function" && depth < 6) {
      return serializeExifValue(record.toJSON(), depth + 1);
    }

    const entries = Object.entries(record).filter(([key]) => key !== "_ctor");
    if (entries.length > 0 && depth < 6) {
      return entries
        .map(([key, entryValue]) => `${key}=${serializeExifValue(entryValue, depth + 1)}`)
        .join(", ");
    }

    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return String(value);
}

export function normalizeSingleValue(value: unknown): TagValue {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null ||
    value === undefined
  ) {
    if (typeof value === "string" && value.startsWith("base64:")) {
      return value;
    }
    if (isStructuredBinary(value)) {
      return value;
    }
    return value;
  }

  return serializeExifValue(value);
}

export function getExifToolTagName(groupedKey: string): string {
  const colonIndex = groupedKey.indexOf(":");
  if (colonIndex === -1) {
    return groupedKey;
  }

  return groupedKey.slice(colonIndex + 1);
}

export function getExifToolTagCandidates(groupedKey: string): string[] {
  const shortName = getExifToolTagName(groupedKey);
  if (shortName === groupedKey) {
    return [groupedKey];
  }

  return [groupedKey, shortName];
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
