'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { ExifTool } = require('exiftool-vendored');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

let mainWindow;
let exiftool;

// ─── Window Setup ────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0d0f12',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    show: false,
  });

  const startUrl = isDev
    ? 'http://localhost:3000'
    : `file://${path.join(__dirname, '../../build/index.html')}`;

  mainWindow.loadURL(startUrl);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  if (isDev) mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  exiftool = new ExifTool({ taskTimeoutMillis: 10000 });
  createWindow();
});

app.on('window-all-closed', async () => {
  if (exiftool) await exiftool.end();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ─── Helpers ─────────────────────────────────────────────────────────────────
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tiff', '.tif', '.bmp', '.heic', '.heif']);

function isImage(filePath) {
  return IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/**
 * Recursively build a tree node for a directory.
 */
function buildTree(dirPath, rootPath) {
  const name = path.basename(dirPath);
  const relativePath = path.relative(rootPath, dirPath);
  const node = {
    id: relativePath || '.',
    name,
    type: 'folder',
    path: dirPath,
    relativePath: relativePath || '.',
    children: [],
  };

  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return node;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      node.children.push(buildTree(fullPath, rootPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      node.children.push({
        id: path.relative(rootPath, fullPath),
        name: entry.name,
        type: 'file',
        path: fullPath,
        relativePath: path.relative(rootPath, fullPath),
        extension: ext,
        isImage: IMAGE_EXTENSIONS.has(ext),
      });
    }
  }

  // Sort: folders first, then files, both alphabetically
  node.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return node;
}

/**
 * Flatten tree to collect all image file nodes.
 */
function collectImages(node, result = []) {
  if (node.type === 'file' && node.isImage) {
    result.push(node);
  }
  if (node.children) {
    for (const child of node.children) collectImages(child, result);
  }
  return result;
}

// ─── IPC: Folder Selection ────────────────────────────────────────────────────
ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

// ─── IPC: Scan Folder ─────────────────────────────────────────────────────────
ipcMain.handle('fs:scanFolder', async (_event, folderPath) => {
  if (!fs.existsSync(folderPath)) {
    throw new Error(`Folder not found: ${folderPath}`);
  }
  const tree = buildTree(folderPath, folderPath);
  const allImages = collectImages(tree);
  return { tree, allImages, rootPath: folderPath };
});

// ─── IPC: Validate Batch Folder ───────────────────────────────────────────────
ipcMain.handle('fs:validateBatchFolder', async (_event, folderPath) => {
  const REQUIRED = ['Historical', 'Present_Neutral'];
  const POSE_VARIANTS = ['Pose_Variation_A', 'Pose_Variation_B'];

  let entries;
  try {
    entries = fs.readdirSync(folderPath, { withFileTypes: true });
  } catch (err) {
    return { valid: false, error: err.message, found: [], missing: [] };
  }

  const subfolderNames = entries.filter(e => e.isDirectory()).map(e => e.name);

  const found = [];
  const missing = [];

  for (const req of REQUIRED) {
    if (subfolderNames.includes(req)) found.push(req);
    else missing.push(req);
  }

  const poseFound = POSE_VARIANTS.find(v => subfolderNames.includes(v));
  if (poseFound) {
    found.push(poseFound);
  } else {
    missing.push('Pose_Variation_A or Pose_Variation_B');
  }

  return {
    valid: missing.length === 0,
    found,
    missing,
    subfolders: subfolderNames,
    folderPath,
  };
});

// ─── IPC: Rename Folder ───────────────────────────────────────────────────────
ipcMain.handle('fs:renameFolder', async (_event, { oldPath, newName }) => {
  const parentDir = path.dirname(oldPath);
  const newPath = path.join(parentDir, newName);

  if (fs.existsSync(newPath)) {
    throw new Error(`A folder named "${newName}" already exists.`);
  }

  fs.renameSync(oldPath, newPath);
  return { success: true, newPath };
});

// ─── IPC: Read Image as Base64 ────────────────────────────────────────────────
ipcMain.handle('fs:readImageBase64', async (_event, imagePath) => {
  const buffer = fs.readFileSync(imagePath);
  const ext = path.extname(imagePath).toLowerCase().replace('.', '');
  const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', tiff: 'image/tiff', tif: 'image/tiff', bmp: 'image/bmp', heic: 'image/heic', heif: 'image/heif' };
  const mime = mimeMap[ext] || 'image/jpeg';
  return `data:${mime};base64,${buffer.toString('base64')}`;
});

// ─── IPC: Get Random Image from Folder ────────────────────────────────────────
ipcMain.handle('fs:getRandomImageFromFolder', async (_event, folderPath) => {
  const entries = fs.readdirSync(folderPath, { withFileTypes: true });
  const images = entries.filter(e => e.isFile() && isImage(e.name));
  if (images.length === 0) return null;
  const pick = images[Math.floor(Math.random() * images.length)];
  const fullPath = path.join(folderPath, pick.name);
  const buffer = fs.readFileSync(fullPath);
  const ext = path.extname(pick.name).toLowerCase().replace('.', '');
  const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', tiff: 'image/tiff', tif: 'image/tiff', bmp: 'image/bmp' };
  const mime = mimeMap[ext] || 'image/jpeg';
  return {
    name: pick.name,
    path: fullPath,
    dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
  };
});

// ─── IPC: Extract Exif Dates (Core Logic) ─────────────────────────────────────
/**
 * Phase 4 Logic — mirrors the Python snippet:
 * 1. Scan up to 16 images in the Historical folder.
 * 2. Attempt DateTimeOriginal / CreateDate via ExifTool.
 * 3. Return found dates and a queue of images missing metadata.
 */
ipcMain.handle('exif:extractHistoricalDates', async (_event, historicalFolderPath) => {
  const entries = fs.readdirSync(historicalFolderPath, { withFileTypes: true });
  const imageFiles = entries
    .filter(e => e.isFile() && isImage(e.name))
    .slice(0, 16)
    .map(e => ({
      name: e.name,
      path: path.join(historicalFolderPath, e.name),
    }));

  const foundDates = {};      // { filename: "YYYY-MM-DDT00:00:00" }
  const missingQueue = [];    // [{ name, path, dataUrl }]

  for (const img of imageFiles) {
    try {
      const tags = await exiftool.read(img.path);
      const rawDate = tags.DateTimeOriginal || tags.CreateDate;

      if (rawDate) {
        // exiftool-vendored returns ExifDateTime objects
        let formatted;
        if (typeof rawDate === 'object' && rawDate.year) {
          const pad = (n) => String(n).padStart(2, '0');
          formatted = `${rawDate.year}-${pad(rawDate.month)}-${pad(rawDate.day)}T00:00:00`;
        } else {
          // Fallback: parse string like "2021:03:15 14:22:00"
          const str = String(rawDate);
          const match = str.match(/(\d{4})[:\-](\d{2})[:\-](\d{2})/);
          if (match) {
            formatted = `${match[1]}-${match[2]}-${match[3]}T00:00:00`;
          }
        }
        if (formatted) {
          foundDates[img.name] = formatted;
          continue;
        }
      }
    } catch {
      // ExifTool failed on this file
    }
    // If we reach here, metadata is missing — add to manual queue
    const buffer = fs.readFileSync(img.path);
    const ext = path.extname(img.name).toLowerCase().replace('.', '');
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    missingQueue.push({
      name: img.name,
      path: img.path,
      dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
    });
  }

  return { foundDates, missingQueue, totalScanned: imageFiles.length };
});

// ─── IPC: Save Metadata JSON ──────────────────────────────────────────────────
ipcMain.handle('fs:saveMetadataJson', async (_event, { batchFolderPath, metadata }) => {
  const outputPath = path.join(batchFolderPath, 'metadata.json');
  fs.writeFileSync(outputPath, JSON.stringify(metadata, null, 2), 'utf-8');
  return { success: true, outputPath };
});

// ─── IPC: Open File in Explorer ───────────────────────────────────────────────
ipcMain.handle('shell:showItemInFolder', async (_event, filePath) => {
  shell.showItemInFolder(filePath);
});

// ─── IPC: List Folder Contents ────────────────────────────────────────────────
ipcMain.handle('fs:listFolder', async (_event, folderPath) => {
  const entries = fs.readdirSync(folderPath, { withFileTypes: true });
  return entries.map(e => ({
    name: e.name,
    isDirectory: e.isDirectory(),
    path: path.join(folderPath, e.name),
  }));
});

ipcMain.handle('path:join', (_event, ...args) => path.join(...args));
ipcMain.handle('path:basename', (_event, p) => path.basename(p));