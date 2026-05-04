'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Expose a safe, typed API to the React renderer via window.electronAPI.
 * No direct Node access is given to the renderer process.
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // ── Dialogs ────────────────────────────────────────────────────────────────
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),

  // ── Filesystem ─────────────────────────────────────────────────────────────
  scanFolder: (folderPath) => ipcRenderer.invoke('fs:scanFolder', folderPath),
  listFolder: (folderPath) => ipcRenderer.invoke('fs:listFolder', folderPath),
  validateBatchFolder: (folderPath) => ipcRenderer.invoke('fs:validateBatchFolder', folderPath),
  renameFolder: (oldPath, newName) => ipcRenderer.invoke('fs:renameFolder', { oldPath, newName }),
  readImageBase64: (imagePath) => ipcRenderer.invoke('fs:readImageBase64', imagePath),
  getRandomImageFromFolder: (folderPath) => ipcRenderer.invoke('fs:getRandomImageFromFolder', folderPath),
  saveMetadataJson: (batchFolderPath, metadata) => ipcRenderer.invoke('fs:saveMetadataJson', { batchFolderPath, metadata }),

  // ── ExifTool ───────────────────────────────────────────────────────────────
  extractHistoricalDates: (historicalFolderPath) => ipcRenderer.invoke('exif:extractHistoricalDates', historicalFolderPath),

  // ── Shell ──────────────────────────────────────────────────────────────────
  showItemInFolder: (filePath) => ipcRenderer.invoke('shell:showItemInFolder', filePath),

  path: {
    join: (...args) => ipcRenderer.invoke('path:join', ...args),
    basename: (p) => ipcRenderer.invoke('path:basename', p),
  }
});
