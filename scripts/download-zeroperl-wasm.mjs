import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(__dirname, "../public/zeroperl.wasm");
const wasmUrl =
  "https://esm.sh/@6over3/zeroperl-ts@1.0.10/zeroperl.wasm";

async function downloadZeroperlWasm() {
  await mkdir(dirname(outputPath), { recursive: true });

  const response = await fetch(wasmUrl);
  if (!response.ok || !response.body) {
    throw new Error(
      `Failed to download zeroperl.wasm (${response.status} ${response.statusText})`,
    );
  }

  await pipeline(Readable.fromWeb(response.body), createWriteStream(outputPath));
  console.log(`Downloaded zeroperl.wasm to ${outputPath}`);
}

await downloadZeroperlWasm();
