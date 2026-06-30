import { readdir, stat } from "node:fs/promises";
import path from "node:path";

async function walkDirectory(directory: string, files: string[]): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isFile()) {
      files.push(fullPath);
      continue;
    }

    if (entry.isDirectory()) {
      await walkDirectory(fullPath, files);
    }
  }
}

export async function collectInputFiles(
  inputs: string[],
  recursive: boolean,
): Promise<string[]> {
  const files: string[] = [];

  for (const input of inputs) {
    const resolved = path.resolve(input);

    let entryStat;
    try {
      entryStat = await stat(resolved);
    } catch {
      throw new Error(`File not found: ${resolved}`);
    }

    if (entryStat.isFile()) {
      files.push(resolved);
      continue;
    }

    if (entryStat.isDirectory()) {
      if (!recursive) {
        throw new Error(
          `Not a file: ${resolved} (use --recursive to scan directories)`,
        );
      }

      await walkDirectory(resolved, files);
      continue;
    }

    throw new Error(`Unsupported path type: ${resolved}`);
  }

  return files;
}
