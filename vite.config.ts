import { resolve } from "node:path";
import { defineConfig } from "vite";
import { BUILD_VERSION } from "./web/version.ts";

export default defineConfig({
  root: resolve(__dirname, "web"),
  publicDir: resolve(__dirname, "public"),
  base: "./",
  build: {
    outDir: resolve(__dirname, "docs"),
    emptyOutDir: true,
  },
  resolve: {
    extensionAlias: {
      ".js": [".ts", ".js"],
    },
  },
  server: {
    port: 3847,
  },
  plugins: [
    {
      name: "inject-build-version",
      transformIndexHtml(html) {
        return html.replaceAll("__BUILD_VERSION__", BUILD_VERSION);
      },
    },
  ],
});
