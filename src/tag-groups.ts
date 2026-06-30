import { serializeExifValue } from "./serialize-value.js";

export const DEFAULT_MAX_VALUE_LENGTH = 120;

export function getGroup(tagName: string): string {
  const colonIndex = tagName.indexOf(":");
  if (colonIndex === -1) {
    return "Other";
  }
  return tagName.slice(0, colonIndex);
}

export function getTagLabel(tagName: string): string {
  const colonIndex = tagName.indexOf(":");
  if (colonIndex === -1) {
    return tagName;
  }
  return tagName.slice(colonIndex + 1);
}

export function formatDisplayValue(
  value: unknown,
  fullValues: boolean,
): string {
  const text = serializeExifValue(value);
  if (fullValues || text.length <= DEFAULT_MAX_VALUE_LENGTH) {
    return text;
  }
  return `${text.slice(0, DEFAULT_MAX_VALUE_LENGTH - 3)}...`;
}

export function groupTags(
  tags: Record<string, unknown>,
): Map<string, [string, unknown][]> {
  const groups = new Map<string, [string, unknown][]>();

  for (const [tagName, value] of Object.entries(tags)) {
    const group = getGroup(tagName);
    const rows = groups.get(group) ?? [];
    rows.push([getTagLabel(tagName), value]);
    groups.set(group, rows);
  }

  return new Map(
    [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
}
