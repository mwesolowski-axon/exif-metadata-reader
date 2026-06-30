import express from "express";
import multer from "multer";
import { mkdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shutdownExifTool } from "./extract.js";
import { formatCsvOutput } from "./format-csv.js";
import { formatJsonOutput } from "./format-json.js";
import { extractFromFiles } from "./run-extraction.js";
import type { OutputFormat } from "./types.js";

export const BUILD_VERSION = "2026-06-30-5";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const port = Number(process.env.PORT ?? 3847);

const upload = multer({
  storage: multer.diskStorage({
    destination: async (_request, _file, callback) => {
      const directory = path.join(os.tmpdir(), "exif-extract-uploads");
      await mkdir(directory, { recursive: true });
      callback(null, directory);
    },
    filename: (_request, file, callback) => {
      const safeName = file.originalname.replace(/[<>:"|?*]/g, "_");
      callback(null, `${Date.now()}-${safeName}`);
    },
  }),
  limits: {
    files: 200,
    fileSize: 2 * 1024 * 1024 * 1024,
  },
});

function parseGroups(value: unknown): string[] | undefined {
  if (typeof value !== "string" || value.trim() === "") {
    return undefined;
  }

  return value
    .split(",")
    .map((group) => group.trim())
    .filter(Boolean);
}

function parseFormat(value: unknown): OutputFormat {
  if (
    value === "json" ||
    value === "table" ||
    value === "both" ||
    value === "csv"
  ) {
    return value;
  }

  return "both";
}

function parseBoolean(value: unknown): boolean {
  return value === true || value === "true" || value === "1" || value === "on";
}

async function cleanupFiles(filePaths: string[]): Promise<void> {
  const directories = new Set<string>();

  for (const filePath of filePaths) {
    directories.add(path.dirname(filePath));
    await rm(filePath, { force: true });
  }

  await Promise.all(
    [...directories].map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
}

const app = express();

app.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  response.setHeader("Pragma", "no-cache");
  response.setHeader("Expires", "0");
  next();
});

app.get("/api/version", (_request, response) => {
  response.json({
    build: BUILD_VERSION,
    publicDir,
    cwd: process.cwd(),
  });
});

async function sendIndexHtml(response: express.Response): Promise<void> {
  const template = await readFile(path.join(publicDir, "index.html"), "utf8");
  const html = template
    .replaceAll("__BUILD_VERSION__", BUILD_VERSION)
    .replaceAll("__ASSET_VERSION__", BUILD_VERSION);
  response.type("html").send(html);
}

app.get("/", async (_request, response) => {
  await sendIndexHtml(response);
});

app.get("/index.html", async (_request, response) => {
  await sendIndexHtml(response);
});

app.use(
  express.static(publicDir, {
    etag: false,
    index: false,
    maxAge: 0,
  }),
);

app.post("/api/extract", upload.array("files"), async (request, response) => {
  const files = request.files as Express.Multer.File[] | undefined;

  if (!files || files.length === 0) {
    response.status(400).json({ error: "No files uploaded." });
    return;
  }

  const format = parseFormat(request.body.format);
  const groups = parseGroups(request.body.groups);
  const allTags = parseBoolean(request.body.allTags);
  const fullValues = parseBoolean(request.body.fullValues);
  const extractBinary = parseBoolean(request.body.extractBinary);

  try {
    const output = await extractFromFiles(
      files.map((file) => ({
        path: file.path,
        displayName: file.originalname,
      })),
      {
        format,
        groups,
        allTags,
        fullValues,
        extractBinary,
      },
    );

    const json = formatJsonOutput(output.results);
    const csv = formatCsvOutput(output.results);

    const payload: Record<string, unknown> = {
      build: BUILD_VERSION,
      results: output.results,
      format,
      json,
      csv,
    };

    if (output.tableHtml !== undefined) {
      payload.tableHtml = output.tableHtml;
    }

    response.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    response.status(500).json({ error: message });
  } finally {
    await cleanupFiles(files.map((file) => file.path));
  }
});

const server = app.listen(port, () => {
  console.log(`EXIF Extractor UI running at http://localhost:${port}`);
  console.log(`Build: ${BUILD_VERSION}`);
  console.log(`Public assets: ${publicDir}`);
  console.log(`Working directory: ${process.cwd()}`);
});

async function shutdown(): Promise<void> {
  server.close();
  await shutdownExifTool();
}

process.on("SIGINT", async () => {
  await shutdown();
  process.exit(130);
});

process.on("SIGTERM", async () => {
  await shutdown();
  process.exit(143);
});
