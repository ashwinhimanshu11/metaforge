import React, { useState, useCallback } from 'react';
import { useApp } from '../store/AppContext';

export default function DropZone() {
  const { dispatch } = useApp();
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadFolder = useCallback(async (folderPath) => {
    if (!folderPath) return;
    setLoading(true);
    setError(null);
    try {
      const result = await window.electronAPI.scanFolder(folderPath);
      dispatch({ type: 'SET_ROOT', payload: result });
    } catch (err) {
      setError(err.message || 'Failed to scan folder.');
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  const handleBrowse = async () => {
    const folderPath = await window.electronAPI.openFolderDialog();
    await loadFolder(folderPath);
  };

  // Electron exposes file paths via drag events on <webview> / standard drop
  const handleDrop = useCallback(async (e) => {
    e.preventDefault();
    setDragging(false);
    const items = e.dataTransfer.files;
    if (!items.length) return;
    // In Electron, dropped folders expose their path via .path
    const first = items[0];
    const folderPath = first.path;
    if (folderPath) await loadFolder(folderPath);
  }, [loadFolder]);

  const handleDragOver = (e) => { e.preventDefault(); setDragging(true); };
  const handleDragLeave = () => setDragging(false);

  return (
    <div className="dropzone-page">
      <div className="dropzone-content">
        <div className="dropzone-brand">
          <span className="dropzone-brand-icon">◈</span>
          <h1 className="dropzone-brand-name">MetaForge</h1>
          <p className="dropzone-brand-tagline">Image Dataset Metadata Manager</p>
        </div>

        <div
          className={`drop-target ${dragging ? 'dragging' : ''} ${loading ? 'loading' : ''}`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          {loading ? (
            <div className="drop-loading">
              <span className="spinner" />
              <p>Scanning folder structure…</p>
            </div>
          ) : (
            <>
              <div className="drop-icon">
                <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                  <rect x="8" y="20" width="48" height="36" rx="4" stroke="currentColor" strokeWidth="2" />
                  <path d="M8 28h48" stroke="currentColor" strokeWidth="2" />
                  <path d="M20 20V14a2 2 0 012-2h20a2 2 0 012 2v6" stroke="currentColor" strokeWidth="2" />
                  <path d="M32 38v-8M28 34l4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h2 className="drop-title">Drop your dataset folder here</h2>
              <p className="drop-subtitle">or select it manually</p>
              <button className="browse-btn" onClick={handleBrowse}>
                Browse Folder
              </button>
            </>
          )}
        </div>

        {error && <div className="drop-error">⚠ {error}</div>}

        <div className="dropzone-hints">
          <div className="hint-item">
            <span className="hint-dot" />
            Recursively scans all subfolders
          </div>
          <div className="hint-item">
            <span className="hint-dot" />
            Supports JPG, PNG, TIFF, HEIC, WEBP
          </div>
          <div className="hint-item">
            <span className="hint-dot" />
            Extracts EXIF metadata automatically
          </div>
        </div>
      </div>
    </div>
  );
}
