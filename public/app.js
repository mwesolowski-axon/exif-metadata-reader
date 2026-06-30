const dropzone = document.querySelector("#dropzone");
const fileInput = document.querySelector("#fileInput");
const folderInput = document.querySelector("#folderInput");
const fileList = document.querySelector("#fileList");
const optionsForm = document.querySelector("#optionsForm");
const extractBtn = document.querySelector("#extractBtn");
const clearBtn = document.querySelector("#clearBtn");
const statusEl = document.querySelector("#status");
const jsonView = document.querySelector("#jsonView");
const tableView = document.querySelector("#tableView");
const downloadActions = document.querySelector("#downloadActions");
const downloadJsonBtn = document.querySelector("#downloadJsonBtn");
const downloadCsvBtn = document.querySelector("#downloadCsvBtn");
const buildVersionEl = document.querySelector("#buildVersion");

/** @type {File[]} */
let selectedFiles = [];
/** @type {{ json?: string, csv?: string, results?: unknown[] } | null} */
let latestDownloads = null;

function suggestDownloadName(results, extension) {
  if (results.length === 1) {
    const base = results[0].fileName
      .replace(/^.*[\\/]/, "")
      .replace(/\.[^.]+$/, "");
    return `${base}.metadata.${extension}`;
  }

  return `metadata-export.${extension}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function escapeCsv(value) {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatTagValueForExport(value) {
  if (value && typeof value === "object" && value.kind === "binary") {
    const dataUrl = value.previewable
      ? `data:${value.mimeType};base64,${value.data}`
      : undefined;
    return {
      kind: value.kind,
      mimeType: value.mimeType,
      sizeBytes: value.sizeBytes,
      encoding: value.encoding,
      extension: value.extension,
      previewable: value.previewable,
      ...(dataUrl ? { dataUrl } : {}),
      data: value.data,
    };
  }

  return value;
}

function exportRecord(result) {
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

function buildJsonExport(results) {
  if (results.length === 1) {
    return JSON.stringify(exportRecord(results[0]), null, 2);
  }
  return JSON.stringify(results.map(exportRecord), null, 2);
}

function formatTagValueForCsv(value) {
  if (value && typeof value === "object" && value.kind === "binary") {
    return `${value.mimeType}, ${value.sizeBytes} bytes (embedded binary)`;
  }

  return value === null || value === undefined ? "" : String(value);
}

function buildCsvExport(results) {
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

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status${type ? ` ${type}` : ""}`;
}

function renderFileList() {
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

function addFiles(fileListLike) {
  const incoming = Array.from(fileListLike);
  if (incoming.length === 0) {
    return;
  }

  const recursive = document.querySelector("#recursive").checked;
  if (!recursive) {
    selectedFiles = incoming.filter(
      (file) => !/[\\/]/.test(file.webkitRelativePath || ""),
    );
    if (selectedFiles.length === 0) {
      selectedFiles = incoming;
    }
  } else {
    selectedFiles = incoming;
  }

  renderFileList();
  setStatus(`${selectedFiles.length} file(s) ready to extract.`);
}

function clearSelection() {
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

function downloadTextFallback(filename, content, mimeType) {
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

async function saveTextFile(content, suggestedName, mimeType, fileDescription) {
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

function updateDownloadButtons(results) {
  latestDownloads = {
    json: buildJsonExport(results),
    csv: buildCsvExport(results),
    results,
  };

  downloadActions.hidden = false;
  downloadJsonBtn.hidden = false;
  downloadCsvBtn.hidden = false;
}

async function loadBuildVersion() {
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    const payload = await response.json();
    if (buildVersionEl) {
      buildVersionEl.textContent = `Build ${payload.build}`;
    }
  } catch {
    // Footer already shows the server-injected build when available.
  }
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
    addFiles(event.dataTransfer.files);
  }
});

fileInput.addEventListener("change", (event) => {
  const target = /** @type {HTMLInputElement} */ (event.currentTarget);
  addFiles(target.files ?? []);
});

folderInput.addEventListener("change", (event) => {
  const target = /** @type {HTMLInputElement} */ (event.currentTarget);
  addFiles(target.files ?? []);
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

  if (selectedFiles.length === 0) {
    setStatus("Choose at least one file or folder first.", "error");
    return;
  }

  const formData = new FormData();
  for (const file of selectedFiles) {
    formData.append("files", file, file.webkitRelativePath || file.name);
  }

  formData.append("format", document.querySelector("#format").value);
  formData.append("groups", document.querySelector("#groups").value);
  formData.append("allTags", document.querySelector("#allTags").checked ? "true" : "false");
  formData.append("extractBinary", document.querySelector("#extractBinary").checked ? "true" : "false");
  formData.append("fullValues", document.querySelector("#fullValues").checked ? "true" : "false");

  extractBtn.disabled = true;
  setStatus(`Extracting metadata from ${selectedFiles.length} file(s)...`, "loading");
  jsonView.hidden = true;
  tableView.hidden = true;

  try {
    const response = await fetch("/api/extract", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error ?? "Extraction failed.");
    }

    if (payload.build && buildVersionEl) {
      buildVersionEl.textContent = `Build ${payload.build}`;
    }

    const errorCount = payload.results.filter((result) => result.error).length;
    const successCount = payload.results.length - errorCount;

    let message = `Processed ${payload.results.length} file(s): ${successCount} succeeded`;
    if (errorCount > 0) {
      message += `, ${errorCount} failed`;
    }
    setStatus(message, errorCount > 0 ? "error" : "success");

    const format = payload.format;
    const jsonText = buildJsonExport(payload.results);
    const csvText = buildCsvExport(payload.results);

    if (format === "json" || format === "both") {
      jsonView.hidden = false;
      jsonView.textContent = jsonText;
    }

    if ((format === "table" || format === "both") && payload.tableHtml) {
      tableView.hidden = false;
      tableView.innerHTML = payload.tableHtml;
    }

    if (format === "csv") {
      jsonView.hidden = false;
      jsonView.textContent = csvText;
    }

    updateDownloadButtons(payload.results);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(message, "error");
    downloadActions.hidden = true;
  } finally {
    extractBtn.disabled = false;
  }
});

loadBuildVersion();
