import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const docsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../docs",
);

await writeFile(path.join(docsDir, ".nojekyll"), "");
console.log("Wrote docs/.nojekyll");
