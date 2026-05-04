# MetaForge — Image Dataset Metadata Manager

A local-first Electron + React desktop application for managing and generating metadata for image datasets. Runs entirely locally — no cloud, no network required.

---

## Project Structure

```
image-metadata-app/
├── src/
│   ├── main/
│   │   ├── main.js          # Electron main process (IPC, filesystem, ExifTool)
│   │   └── preload.js       # Secure context bridge (exposes electronAPI)
│   └── renderer/
│       ├── store/
│       │   └── AppContext.js    # Global state (useReducer)
│       ├── components/
│       │   ├── DropZone.js      # Phase 1: Landing / drag-and-drop
│       │   ├── Sidebar.js       # Phase 2: VS Code-style file tree
│       │   ├── Workspace.js     # Phase 2–4: Image list, validation, workflow
│       │   ├── MetadataPanel.js # Phase 2–4: Form inputs & JSON output
│       │   └── Notification.js  # Toast notifications
│       ├── App.js               # Root layout / phase router
│       ├── index.js             # React entry point
│       └── styles.css           # Full design system (dark IDE theme)
├── public/
│   └── index.html
├── package.json
├── .env
└── README.md
```

---

## Setup

### Prerequisites

- Node.js 18+
- npm 9+

### Install

```bash
cd image-metadata-app
npm install
```

ExifTool is installed automatically via `exiftool-vendored` (no system binary needed).

### Development

```bash
npm run dev
```

This starts the React dev server on port 3000, then launches Electron pointing at it.

### Production Build

```bash
npm run build
```

Outputs a platform-native installer to `dist/`.

---

## Architecture Overview

### IPC Bridge (main ↔ renderer)

All filesystem operations happen in the **main process** (`main.js`). The renderer never touches Node APIs directly — it communicates through `window.electronAPI` (exposed by `preload.js`).

| IPC Handle | Purpose |
|---|---|
| `dialog:openFolder` | Native folder picker |
| `fs:scanFolder` | Recursive tree + image list |
| `fs:validateBatchFolder` | Checks for required subfolders |
| `fs:renameFolder` | Renames on real filesystem |
| `fs:readImageBase64` | Reads image → data URL |
| `fs:getRandomImageFromFolder` | Random image for reference display |
| `exif:extractHistoricalDates` | ExifTool pipeline (core logic) |
| `fs:saveMetadataJson` | Writes metadata.json to batch folder |
| `shell:showItemInFolder` | Opens Finder/Explorer to output file |

---

## Core Logic: ExifTool Date Extraction (`exif:extractHistoricalDates`)

Implements the Python reference logic in Node.js:

```
1. Scan up to 16 images in the Historical/ folder
2. For each image:
   a. Run ExifTool → read DateTimeOriginal or CreateDate
   b. If found → format as "YYYY-MM-DDT00:00:00" → add to foundDates{}
   c. If missing → encode image as base64 → add to missingQueue[]
3. Return { foundDates, missingQueue, totalScanned }
4. Renderer shows missingQueue images one-by-one for manual YYYY-MM-DD entry
5. On each manual entry → RESOLVE_MISSING_DATE action merges into historicalDates
6. When queue exhausted → advance to 'form' step for participant metadata
```

---

## Validation Rules

A **Batch Folder** is valid when it contains ALL of:
- `Historical/`
- `Present_Neutral/`
- `Pose_Variation_A/` **OR** `Pose_Variation_B/`

If invalid, an in-app rename tool appears. Renaming is performed via `fs.renameSync` — changes are immediate on the real filesystem.

---

## Output: `metadata.json`

```json
{
  "batch_folder": "Subject_001",
  "country": "DE",
  "date_of_birth": "1985-07",
  "gender": "Female",
  "ethnicity": "White or Caucasian",
  "device_os": "Android 13",
  "historic_capture_dates": {
    "IMG_001.jpg": "2018-06-15T00:00:00",
    "IMG_002.jpg": "2019-11-03T00:00:00"
  },
  "pose_variation": "Pose_Variation_A",
  "reference_image": "present_001.jpg",
  "generated_at": "2025-01-15T10:23:45.000Z"
}
```

Saved directly into the batch folder as `metadata.json`.

---

## Workflow Phases

| Phase | State `workflowStep` | Workspace Shows |
|---|---|---|
| Landing | — | Drop zone |
| Explorer | `idle` | Image list + validation |
| EXIF extraction | `extracting` | Spinner |
| Manual date entry | `manual_date` | Image + date picker (loop) |
| Fill form | `form` | Reference image |
| Complete | `done` | Success + reveal button |
