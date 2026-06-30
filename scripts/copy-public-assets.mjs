import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");

await mkdir(publicDir, { recursive: true });

for (const asset of ["favicon.ico", "icon.png"]) {
  await copyFile(path.join(root, asset), path.join(publicDir, asset));
}

console.log("Copied favicon.ico and icon.png to public/");
