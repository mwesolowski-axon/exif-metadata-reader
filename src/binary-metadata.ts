import type { StructuredBinaryValue, TagValue } from "./types.js";

const BASE64_PREFIX = "base64:";

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  const slice = bytes.subarray(start, start + length);
  return new TextDecoder().decode(slice);
}

function detectMimeType(buffer: Uint8Array): {
  mimeType: string;
  extension: string;
  previewable: boolean;
} {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg", previewable: true };
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mimeType: "image/png", extension: "png", previewable: true };
  }

  if (buffer.length >= 6 && readAscii(buffer, 0, 6) === "GIF87a") {
    return { mimeType: "image/gif", extension: "gif", previewable: true };
  }

  if (buffer.length >= 6 && readAscii(buffer, 0, 6) === "GIF89a") {
    return { mimeType: "image/gif", extension: "gif", previewable: true };
  }

  if (
    buffer.length >= 12 &&
    readAscii(buffer, 0, 4) === "RIFF" &&
    readAscii(buffer, 8, 4) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp", previewable: true };
  }

  if (buffer.length >= 2 && readAscii(buffer, 0, 2) === "BM") {
    return { mimeType: "image/bmp", extension: "bmp", previewable: true };
  }

  if (buffer.length >= 4 && readAscii(buffer, 0, 4) === "%PDF") {
    return {
      mimeType: "application/pdf",
      extension: "pdf",
      previewable: false,
    };
  }

  return {
    mimeType: "application/octet-stream",
    extension: "bin",
    previewable: false,
  };
}

function base64ToBytes(data: string): Uint8Array | null {
  try {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function isStructuredBinary(value: unknown): value is StructuredBinaryValue {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as StructuredBinaryValue).kind === "binary"
  );
}

export function structureBase64Value(value: string): StructuredBinaryValue | null {
  if (!value.startsWith(BASE64_PREFIX)) {
    return null;
  }

  const data = value.slice(BASE64_PREFIX.length);
  if (!data) {
    return null;
  }

  const buffer = base64ToBytes(data);
  if (!buffer || buffer.length === 0) {
    return null;
  }

  const detected = detectMimeType(buffer);

  return {
    kind: "binary",
    mimeType: detected.mimeType,
    sizeBytes: buffer.length,
    encoding: "base64",
    data,
    extension: detected.extension,
    previewable: detected.previewable,
  };
}

export function structureBinaryTags(
  tags: Record<string, TagValue>,
): Record<string, TagValue> {
  const updated: Record<string, TagValue> = { ...tags };

  for (const [key, value] of Object.entries(tags)) {
    if (typeof value !== "string" || !value.startsWith(BASE64_PREFIX)) {
      continue;
    }

    const structured = structureBase64Value(value);
    if (structured) {
      updated[key] = structured;
    }
  }

  return updated;
}

export function binaryDataUrl(binary: StructuredBinaryValue): string {
  return `data:${binary.mimeType};base64,${binary.data}`;
}

export function binaryDownloadName(
  tagLabel: string,
  binary: StructuredBinaryValue,
): string {
  const safeTag = tagLabel.replace(/[<>:"/\\|?*]+/g, "_");
  return `${safeTag}.${binary.extension}`;
}

export function summarizeBinary(binary: StructuredBinaryValue): string {
  return `${binary.mimeType}, ${binary.sizeBytes.toLocaleString()} bytes`;
}
