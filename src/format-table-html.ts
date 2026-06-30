import {
  binaryDataUrl,
  binaryDownloadName,
  isStructuredBinary,
  summarizeBinary,
} from "./binary-metadata.js";
import {
  formatDisplayValue,
  groupTags,
} from "./tag-groups.js";
import type { MetadataResult } from "./types.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTagValue(
  tag: string,
  value: unknown,
  fullValues: boolean,
): string {
  if (isStructuredBinary(value)) {
    const summary = escapeHtml(summarizeBinary(value));
    const downloadName = escapeHtml(binaryDownloadName(tag, value));
    const dataUrl = escapeHtml(binaryDataUrl(value));

    const parts = [
      `<div class="binary-value">`,
      `<p class="binary-meta">${summary}</p>`,
    ];

    if (value.previewable) {
      parts.push(
        `<img class="binary-preview" src="${dataUrl}" alt="${escapeHtml(tag)} preview" />`,
      );
    }

    parts.push(
      `<a class="button secondary binary-download" href="${dataUrl}" download="${downloadName}">Download ${escapeHtml(value.extension.toUpperCase())}</a>`,
    );

    if (fullValues) {
      parts.push(
        `<details class="binary-details"><summary>Show base64</summary><code class="binary-data">${escapeHtml(value.data.slice(0, 4000))}${value.data.length > 4000 ? "..." : ""}</code></details>`,
      );
    }

    parts.push("</div>");
    return parts.join("");
  }

  return escapeHtml(formatDisplayValue(value, fullValues));
}

function renderGroupTable(
  group: string,
  rows: [string, unknown][],
  fullValues: boolean,
): string {
  const body = rows
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([tag, value]) =>
        `<tr><th scope="row">${escapeHtml(tag)}</th><td>${renderTagValue(tag, value, fullValues)}</td></tr>`,
    )
    .join("");

  return `<section class="tag-group"><h3>${escapeHtml(group)}</h3><table><thead><tr><th>Tag</th><th>Value</th></tr></thead><tbody>${body}</tbody></table></section>`;
}

export function formatTableHtml(
  results: MetadataResult[],
  options: { fullValues?: boolean } = {},
): string {
  const fullValues = options.fullValues ?? false;
  const sections: string[] = [];

  for (const result of results) {
    const fileSection: string[] = [
      `<article class="file-result">`,
      `<header class="file-header"><h2>${escapeHtml(result.fileName)}</h2>`,
    ];

    if (result.fileSize !== undefined) {
      fileSection.push(
        `<p class="file-size">Size: ${result.fileSize.toLocaleString()} bytes</p>`,
      );
    }

    fileSection.push("</header>");

    if (result.error) {
      fileSection.push(
        `<p class="error">${escapeHtml(result.error)}</p></article>`,
      );
      sections.push(fileSection.join(""));
      continue;
    }

    if (Object.keys(result.tags).length === 0) {
      fileSection.push(
        `<p class="empty">No metadata tags found.</p></article>`,
      );
      sections.push(fileSection.join(""));
      continue;
    }

    for (const [group, rows] of groupTags(result.tags)) {
      fileSection.push(renderGroupTable(group, rows, fullValues));
    }

    fileSection.push("</article>");
    sections.push(fileSection.join(""));
  }

  return sections.join("");
}
