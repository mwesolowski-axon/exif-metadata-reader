# exif-extract

CLI tool to extract all metadata from files using [ExifTool](https://exiftool.org/). Supports images, video, audio, PDFs, and hundreds of other formats.

## Requirements

- Node.js 20 or newer

## Install

```bash
cd "C:\Users\mwesolowski\Documents\Axon\EXIF Extractor"
npm install
npm run build
```

To use globally from anywhere:

```bash
npm link
```

## Usage

```bash
# Table output (default)
npx exif-extract video.mp4

# JSON to stdout
npx exif-extract video.mp4 --format json

# Table and JSON together
npx exif-extract video.mp4 --format both

# Save JSON to a file
npx exif-extract video.mp4 --output metadata.json

# Multiple files
npx exif-extract photo.jpg video.mp4 audio.mp3

# Recursive folder scan
npx exif-extract ./evidence/ --recursive --output ./metadata/

# Filter to specific tag groups
npx exif-extract video.mp4 --groups GPS,EXIF,QuickTime

# Include empty tags and show full values in tables
npx exif-extract video.mp4 --all-tags --full-values

# Extract binary metadata (thumbnails, preview images, etc.)
npx exif-extract photo.jpg --binary

# CSV output
npx exif-extract video.mp4 --format csv --output metadata.csv
```

During development:

```bash
npm run dev -- video.mp4 --format json
```

## Web UI

The web UI runs entirely in your browser using ExifTool WebAssembly. Files never leave your device.

### Local development

```bash
npm install
npm run dev:web
```

Open http://localhost:3847

On first run, `dev:web` downloads the ExifTool Perl runtime (`zeroperl.wasm`, about 24 MB) into `public/`. This file is gitignored and fetched automatically before `dev:web` and `build:web`.

### Production build (GitHub Pages)

```bash
npm run build:web
```

This writes a static site to `docs/`. Publishing:

1. Push to `main`. The **Deploy GitHub Pages** workflow builds the site and pushes it to the `gh-pages` branch.
2. Open [Settings → Pages](https://github.com/mwesolowski-axon/exif-metadata-reader/settings/pages).
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Set **Branch** to **`gh-pages`** and folder **`/ (root)`**.
5. Open `https://mwesolowski-axon.github.io/exif-metadata-reader/`.

If you see the README instead of the upload UI, Pages is pointed at the wrong branch. It must be **`gh-pages`**, not `main`. The `main` branch only holds source code; the built app is on `gh-pages`.

If the **Deploy GitHub Pages** workflow fails with a permissions error, open **Settings → Actions → General → Workflow permissions** and set **Read and write permissions**, then re-run the workflow.

The first extraction downloads the ExifTool runtime (about 15 MB). Later runs use the browser cache.

### Legacy local server UI

The older Node/Express UI is still available if you prefer a local server process:

```bash
npm run ui
npm run start:ui   # after npm run build
```

## Standalone Windows executable

You can bundle the app into a self-contained `.exe` (includes Node.js and ExifTool). Requires dev dependencies installed:

```bash
npm install
npm run package:win
```

This creates `release/exif-extract-ui.exe`. Double-click or run from a terminal; then open http://localhost:3847.

For CLI-only:

```bash
npm run package:cli:win
```

This creates `release/exif-extract.exe`.

Notes:

- Packaging is supported on Windows x64. macOS/Linux builds are possible with `pkg` targets but are not scripted here.
- The executable is large (roughly 80-120 MB) because it bundles Node and ExifTool.
- Antivirus software may flag new `pkg` executables until they are signed or allowlisted.

## Options

| Option | Description |
|--------|-------------|
| `-f, --format <format>` | `json`, `table`, `both`, or `csv` (default: `table`) |
| `-o, --output <path>` | Write JSON or CSV to a file or directory |
| `-r, --recursive` | Recursively scan directories |
| `-g, --groups <groups>` | Comma-separated tag groups (e.g. `GPS,EXIF,QuickTime`) |
| `--all-tags` | Include empty/null tags |
| `-b, --binary` | Extract binary metadata blocks (thumbnails, preview images, etc.) |
| `--full-values` | Do not truncate long values in table output |

## JSON output shape

```json
{
  "fileName": "video.mp4",
  "fileSize": 256901120,
  "tags": {
    "File:FileName": "video.mp4",
    "QuickTime:Duration": "0:05:32",
    "GPS:GPSLatitude": "32 deg 13' 18.12\" N"
  }
}
```

For multiple files, JSON output is an array of these objects unless `--output` points to a directory, in which case one JSON file is written per input file.

CSV columns are `Group`, `Tag`, and `Value` only. Multiple files are separated by a blank line in the CSV.

## Supported formats

This tool delegates format support to ExifTool. See the full list:

https://exiftool.org/#supported

Video metadata typically appears under groups like `QuickTime`, `RIFF`, `Matroska`, or `Composite`. Still-image camera data appears under `EXIF`, `IFD0`, `GPS`, and `XMP`.

## Notes

- Metadata is read from file headers and embedded streams; full video/audio content is not scanned, so large files are usually fast.
- `--output` writes JSON or CSV depending on `--format`.
- Errors on individual files in a batch are reported, but processing continues for the remaining files.
