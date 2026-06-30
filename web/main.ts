import { formatTableHtml } from "../src/format-table-html.js";
import type { MetadataResult, OutputFormat } from "../src/types.js";
import { extractFilesMetadata } from "./extract.js";
import { snapshotFiles } from "./files.js";
import { BUILD_VERSION } from "./version.js";

const dropzone = document.querySelector("#dropzone") as HTMLDivElement;
const chooseFilesLabel = document.querySelector(
  "#chooseFilesLabel",
) as HTMLLabelElement;
const chooseFolderLabel = document.querySelector(
  "#chooseFolderLabel",
) as HTMLLabelElement;
const fileInput = document.querySelector("#fileInput") as HTMLInputElement;
const folderInput = document.querySelector("#folderInput") as HTMLInputElement;
const fileList = document.querySelector("#fileList") as HTMLUListElement;
const optionsForm = document.querySelector("#optionsForm") as HTMLFormElement;
const extractBtn = document.querySelector("#extractBtn") as HTMLButtonElement;
const clearBtn = document.querySelector("#clearBtn") as HTMLButtonElement;
const statusEl = document.querySelector("#status") as HTMLDivElement;
const jsonView = document.querySelector("#jsonView") as HTMLPreElement;
const tableView = document.querySelector("#tableView") as HTMLDivElement;
const downloadActions = document.querySelector(
  "#downloadActions",
) as HTMLDivElement;
const downloadJsonBtn = document.querySelector(
  "#downloadJsonBtn",
) as HTMLButtonElement;
const downloadCsvBtn = document.querySelector(
  "#downloadCsvBtn",
) as HTMLButtonElement;
const buildVersionEl = document.querySelector("#buildVersion") as HTMLSpanElement;

let selectedFiles: File[] = [];
let isExtracting = false;
let latestDownloads: {
  json?: string;
  csv?: string;
  results?: MetadataResult[];
} | null = null;

function suggestDownloadName(results: MetadataResult[], extension: string): string {
  if (results.length === 1) {
    const base = results[0].fileName
      .replace(/^.*[\\/]/, "")
      .replace(/\.[^.]+$/, "");
    return `${base}.metadata.${extension}`;
  }

  return `metadata-export.${extension}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatTagValueForExport(value: unknown): unknown {
  if (value && typeof value === "object" && "kind" in value && value.kind === "binary") {
    const binary = value as {
      kind: string;
      mimeType: string;
      sizeBytes: number;
      encoding: string;
      extension: string;
      previewable: boolean;
      data: string;
    };
    const dataUrl = binary.previewable
      ? `data:${binary.mimeType};base64,${binary.data}`
      : undefined;
    return {
      kind: binary.kind,
      mimeType: binary.mimeType,
      sizeBytes: binary.sizeBytes,
      encoding: binary.encoding,
      extension: binary.extension,
      previewable: binary.previewable,
      ...(dataUrl ? { dataUrl } : {}),
      data: binary.data,
    };
  }

  return value;
}

function exportRecord(result: MetadataResult): Record<string, unknown> {
  const tags = Object.fromEntries(
    Object.entries(result.tags).map(([key, value]) => [
      key,
      formatTagValueForExport(value),
    ]),
  );

  return {
    fileName: result.fileName,
    ...(result.fileSize !== undefined ? { fileSize: result.fileSize } : {}),
    tags,
    ...(result.error ? { error: result.error } : {}),
  };
}

function buildJsonExport(results: MetadataResult[]): string {
  if (results.length === 1) {
    return JSON.stringify(exportRecord(results[0]), null, 2);
  }
  return JSON.stringify(results.map(exportRecord), null, 2);
}

function formatTagValueForCsv(value: unknown): string {
  if (value && typeof value === "object" && "kind" in value && value.kind === "binary") {
    const binary = value as { mimeType: string; sizeBytes: number };
    return `${binary.mimeType}, ${binary.sizeBytes} bytes (embedded binary)`;
  }

  return value === null || value === undefined ? "" : String(value);
}

function buildCsvExport(results: MetadataResult[]): string {
  const lines = ["Group,Tag,Value"];

  for (const result of results) {
    if (results.length > 1 && lines.length > 1) {
      lines.push("");
    }

    if (result.error) {
      lines.push(["Error", "Message", escapeCsv(result.error)].join(","));
      continue;
    }

    for (const [tagName, value] of Object.entries(result.tags)) {
      const colonIndex = tagName.indexOf(":");
      const group = colonIndex === -1 ? "Other" : tagName.slice(0, colonIndex);
      const tag = colonIndex === -1 ? tagName : tagName.slice(colonIndex + 1);
      const text = formatTagValueForCsv(value);
      lines.push([escapeCsv(group), escapeCsv(tag), escapeCsv(text)].join(","));
    }
  }

  return `${lines.join("\n")}\n`;
}

function setStatus(message: string, type = ""): void {
  statusEl.textContent = message;
  statusEl.className = `status${type ? ` ${type}` : ""}`;
}

function renderFileList(): void {
  if (selectedFiles.length === 0) {
    fileList.hidden = true;
    fileList.innerHTML = "";
    return;
  }

  fileList.hidden = false;
  fileList.innerHTML = selectedFiles
    .map(
      (file) =>
        `<li><span>${file.webkitRelativePath || file.name}</span><span>${formatBytes(file.size)}</span></li>`,
    )
    .join("");
}

function setPickerDisabled(disabled: boolean): void {
  for (const label of [chooseFilesLabel, chooseFolderLabel]) {
    label.classList.toggle("is-disabled", disabled);
    if (disabled) {
      label.setAttribute("aria-disabled", "true");
    } else {
      label.removeAttribute("aria-disabled");
    }
  }
}

function filterSelectedFiles(
  incoming: File[],
  source: "files" | "folder" | "drop",
): File[] {
  const fromFolder =
    source === "folder" ||
    incoming.some((file) => file.webkitRelativePath.includes("/"));

  if (!fromFolder) {
    return incoming;
  }

  const recursive = (document.querySelector("#recursive") as HTMLInputElement)
    .checked;
  if (recursive) {
    return incoming;
  }

  return incoming.filter((file) => !file.webkitRelativePath.includes("/"));
}

async function addFiles(
  fileListLike: FileList | File[],
  source: "files" | "folder" | "drop",
): Promise<void> {
  const incoming = snapshotFiles(Array.from(fileListLike));
  if (incoming.length === 0) {
    setStatus("No file was selected.", "error");
    return;
  }

  selectedFiles = filterSelectedFiles(incoming, source);
  if (selectedFiles.length === 0) {
    setStatus(
      "No files matched the current folder options. Enable nested files or choose different files.",
      "error",
    );
    renderFileList();
    return;
  }

  renderFileList();
  setStatus(`Selected ${selectedFiles.length} file(s). Extracting metadata...`, "loading");

  try {
    await runExtraction();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(message, "error");
  }
}

function clearSelection(): void {
  selectedFiles = [];
  latestDownloads = null;
  fileInput.value = "";
  folderInput.value = "";
  renderFileList();
  jsonView.hidden = true;
  tableView.hidden = true;
  downloadActions.hidden = true;
  jsonView.textContent = "";
  tableView.innerHTML = "";
  setStatus("Upload a file to get started.");
}

function downloadTextFallback(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function saveTextFile(
  content: string,
  suggestedName: string,
  mimeType: string,
  fileDescription: string,
): Promise<void> {
  const blob = new Blob([content], { type: mimeType });
  const extension = suggestedName.includes(".")
    ? `.${suggestedName.split(".").pop()}`
    : mimeType.includes("json")
      ? ".json"
      : ".csv";

  if (typeof window.showSaveFilePicker === "function") {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: fileDescription,
            accept: {
              [mimeType]: [extension],
            },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
    }
  }

  downloadTextFallback(suggestedName, content, mimeType);
}

function updateDownloadButtons(results: MetadataResult[]): void {
  latestDownloads = {
    json: buildJsonExport(results),
    csv: buildCsvExport(results),
    results,
  };

  downloadActions.hidden = false;
  downloadJsonBtn.hidden = false;
  downloadCsvBtn.hidden = false;
}

function parseGroups(value: string): string[] | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  return trimmed
    .split(",")
    .map((group) => group.trim())
    .filter(Boolean);
}

function getExtractionOptions(): {
  format: OutputFormat;
  groups: string[] | undefined;
  allTags: boolean;
  extractBinary: boolean;
  fullValues: boolean;
} {
  return {
    format: (document.querySelector("#format") as HTMLSelectElement)
      .value as OutputFormat,
    groups: parseGroups(
      (document.querySelector("#groups") as HTMLInputElement).value,
    ),
    allTags: (document.querySelector("#allTags") as HTMLInputElement).checked,
    extractBinary: (document.querySelector("#extractBinary") as HTMLInputElement)
      .checked,
    fullValues: (document.querySelector("#fullValues") as HTMLInputElement)
      .checked,
  };
}

async function runExtraction(): Promise<void> {
  if (isExtracting) {
    return;
  }

  if (selectedFiles.length === 0) {
    setStatus("Choose at least one file or folder first.", "error");
    return;
  }

  const { format, groups, allTags, extractBinary, fullValues } =
    getExtractionOptions();

  isExtracting = true;
  extractBtn.disabled = true;
  setPickerDisabled(true);
  setStatus(
    `Loading ExifTool and extracting metadata from ${selectedFiles.length} file(s)...`,
    "loading",
  );
  jsonView.hidden = true;
  tableView.hidden = true;

  try {
    const results = await extractFilesMetadata(
      selectedFiles,
      {
        groups,
        allTags,
        extractBinary,
      },
      (completed, total, fileName) => {
        const label =
          completed === 0
            ? "Loading ExifTool runtime"
            : `Extracting ${completed}/${total}`;
        setStatus(`${label}: ${fileName}`, "loading");
      },
    );

    const errorCount = results.filter((result) => result.error).length;
    const successCount = results.length - errorCount;

    let message = `Processed ${results.length} file(s): ${successCount} succeeded`;
    if (errorCount > 0) {
      message += `, ${errorCount} failed`;
    }
    setStatus(message, errorCount > 0 ? "error" : "success");

    const jsonText = buildJsonExport(results);
    const csvText = buildCsvExport(results);

    if (format === "json" || format === "both") {
      jsonView.hidden = false;
      jsonView.textContent = jsonText;
    }

    if (format === "table" || format === "both") {
      tableView.hidden = false;
      tableView.innerHTML = formatTableHtml(results, { fullValues });
    }

    if (format === "csv") {
      jsonView.hidden = false;
      jsonView.textContent = csvText;
    }

    updateDownloadButtons(results);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(message, "error");
    downloadActions.hidden = true;
  } finally {
    isExtracting = false;
    extractBtn.disabled = false;
    setPickerDisabled(false);
  }
}

if (buildVersionEl) {
  buildVersionEl.textContent = `Build ${BUILD_VERSION}`;
}

dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("dragover");
});

dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("dragover");

  if (event.dataTransfer?.files) {
    void addFiles(event.dataTransfer.files, "drop");
  }
});

chooseFilesLabel.addEventListener("mousedown", () => {
  fileInput.value = "";
});

chooseFolderLabel.addEventListener("mousedown", () => {
  folderInput.value = "";
});

fileInput.addEventListener("change", () => {
  const incoming = Array.from(fileInput.files ?? []);
  if (incoming.length === 0) {
    return;
  }

  void addFiles(incoming, "files");
});

folderInput.addEventListener("change", () => {
  const incoming = Array.from(folderInput.files ?? []);
  if (incoming.length === 0) {
    return;
  }

  void addFiles(incoming, "folder");
});

clearBtn.addEventListener("click", clearSelection);

downloadJsonBtn.addEventListener("click", async () => {
  if (!latestDownloads?.json || !latestDownloads.results) return;
  const suggestedName = suggestDownloadName(latestDownloads.results, "json");
  await saveTextFile(
    latestDownloads.json,
    suggestedName,
    "application/json",
    "JSON metadata file",
  );
});

downloadCsvBtn.addEventListener("click", async () => {
  if (!latestDownloads?.csv || !latestDownloads.results) return;
  const suggestedName = suggestDownloadName(latestDownloads.results, "csv");
  await saveTextFile(
    latestDownloads.csv,
    suggestedName,
    "text/csv",
    "CSV metadata file",
  );
});

optionsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await runExtraction();
});
