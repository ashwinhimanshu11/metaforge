import React, { useState } from 'react';
import { useApp } from '../store/AppContext';

// ─── Validation Panel ──────────────────────────────────────────────────────────
function ValidationPanel() {
  const { state, dispatch } = useApp();
  const { validation, batchFolder } = state;
  const [renaming, setRenaming] = useState(null); // { path, currentName }
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState('');

  if (!batchFolder || !validation) return null;

  const startRename = (subfolder) => {
    setRenaming({ path: subfolder.path, currentName: subfolder.name });
    setNewName(subfolder.name);
    setRenameError('');
  };

  const commitRename = async () => {
    if (!newName.trim() || newName === renaming.currentName) {
      setRenaming(null);
      return;
    }
    try {
      await window.electronAPI.renameFolder(renaming.path, newName.trim());
      // Re-scan to refresh tree
      const result = await window.electronAPI.scanFolder(state.rootPath);
      dispatch({ type: 'UPDATE_TREE', payload: result });
      // Re-validate the batch folder (path might have changed if batch itself was renamed)
      const revalidate = await window.electronAPI.validateBatchFolder(batchFolder.path);
      dispatch({ type: 'SET_VALIDATION', payload: revalidate });
      dispatch({ type: 'SET_NOTIFICATION', payload: { type: 'success', message: `Renamed to "${newName}"` } });
      setRenaming(null);
    } catch (err) {
      setRenameError(err.message);
    }
  };

  const subfolders = validation.subfolders || [];

  return (
    <div className={`validation-panel ${validation.valid ? 'valid' : 'invalid'}`}>
      <div className="validation-header">
        <span className="validation-icon">{validation.valid ? '✓' : '⚠'}</span>
        <div>
          <strong>{validation.valid ? 'Batch folder is valid' : 'Batch folder structure invalid'}</strong>
          <p className="validation-path">{batchFolder.path}</p>
        </div>
      </div>

      <div className="validation-checks">
        {['Historical', 'Present_Neutral', 'Pose_Variation_A / Pose_Variation_B'].map(req => {
          const found = validation.found.some(f =>
            req.includes('/') ? (f === 'Pose_Variation_A' || f === 'Pose_Variation_B') : f === req
          );
          return (
            <div key={req} className={`check-row ${found ? 'ok' : 'fail'}`}>
              <span className="check-icon">{found ? '✓' : '✗'}</span>
              <span className="check-label">{req}</span>
            </div>
          );
        })}
      </div>

      {!validation.valid && subfolders.length > 0 && (
        <div className="rename-section">
          <p className="rename-hint">Rename a subfolder to match the required structure:</p>
          <div className="subfolder-list">
            {subfolders.map(name => {
              const subfPath = `${batchFolder.path}/${name}`;
              return (
                <div key={name} className="subfolder-row">
                  {renaming?.currentName === name ? (
                    <div className="rename-form">
                      <input
                        className="rename-input"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(null); }}
                        autoFocus
                      />
                      <button className="rename-confirm-btn" onClick={commitRename}>✓</button>
                      <button className="rename-cancel-btn" onClick={() => setRenaming(null)}>✗</button>
                      {renameError && <span className="rename-error">{renameError}</span>}
                    </div>
                  ) : (
                    <>
                      <span className="subfolder-name">📁 {name}</span>
                      <button className="rename-btn" onClick={() => startRename({ path: subfPath, name })}>Rename</button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Image List View ───────────────────────────────────────────────────────────
function ImageListView() {
  const { state, dispatch } = useApp();
  const { allImages, validation, batchFolder } = state;

  const canStart = validation?.valid && batchFolder;

  const handleStartWorkflow = async () => {
    // Get reference image from Present_Neutral
    const presentNeutralPath = `${batchFolder.path}/Present_Neutral`;
    const refImg = await window.electronAPI.getRandomImageFromFolder(presentNeutralPath);
    dispatch({ type: 'SET_REFERENCE_IMAGE', payload: refImg });

    // Begin EXIF extraction
    dispatch({ type: 'SET_WORKFLOW_STEP', payload: 'extracting' });
    const historicalPath = `${batchFolder.path}/Historical`;
    const { foundDates, missingQueue } = await window.electronAPI.extractHistoricalDates(historicalPath);
    dispatch({ type: 'SET_HISTORICAL_DATES', payload: { foundDates, missingQueue } });

    if (missingQueue.length > 0) {
      dispatch({ type: 'SET_WORKFLOW_STEP', payload: 'manual_date' });
    } else {
      dispatch({ type: 'SET_WORKFLOW_STEP', payload: 'form' });
    }
  };

  return (
    <div className="workspace-content">
      <ValidationPanel />

      <div className="workspace-toolbar">
        <div className="toolbar-left">
          <h3 className="workspace-section-title">
            All Images
            <span className="count-badge">{allImages.length}</span>
          </h3>
        </div>
        <div className="toolbar-right">
          {!canStart && !batchFolder && (
            <span className="toolbar-hint">Select a batch folder in the tree (⌖) to begin</span>
          )}
          <button
            className={`start-btn ${canStart ? 'active' : 'disabled'}`}
            onClick={canStart ? handleStartWorkflow : undefined}
            disabled={!canStart}
          >
            ▶ Start JSON Creation
          </button>
        </div>
      </div>

      <div className="image-list">
        <div className="image-list-header">
          <span className="col-thumb" />
          <span className="col-name">Filename</span>
          <span className="col-path">Relative Path</span>
          <span className="col-ext">Ext</span>
        </div>
        {allImages.length === 0 ? (
          <div className="image-list-empty">No images found in this folder</div>
        ) : (
          allImages.map((img, i) => (
            <div key={img.id} className={`image-row ${i % 2 === 0 ? 'even' : ''}`}>
              <span className="col-thumb">
                <span className="thumb-placeholder">🖼</span>
              </span>
              <span className="col-name">{img.name}</span>
              <span className="col-path">{img.relativePath}</span>
              <span className="col-ext">{img.extension?.toUpperCase().replace('.', '')}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── Manual Date Input Step ────────────────────────────────────────────────────
function ManualDateStep() {
  const { state, dispatch } = useApp();
  const { missingDateQueue, currentMissingIndex } = state;
  const [manualDate, setManualDate] = useState('');
  const [error, setError] = useState('');

  const current = missingDateQueue[currentMissingIndex];
  if (!current) return null;

  const total = missingDateQueue.length;
  const progress = currentMissingIndex + 1;

  const handleConfirm = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(manualDate)) {
      setError('Please enter a valid date in YYYY-MM-DD format');
      return;
    }
    dispatch({ type: 'RESOLVE_MISSING_DATE', payload: { filename: current.name, date: manualDate } });
    setManualDate('');
    setError('');
  };

  return (
    <div className="workspace-content manual-date-view">
      <div className="manual-date-header">
        <h3>📅 Manual Date Entry</h3>
        <div className="progress-badge">{progress} / {total}</div>
      </div>
      <p className="manual-date-hint">
        EXIF date missing for this image. Please enter the approximate capture date.
      </p>

      <div className="manual-image-container">
        <img
          src={current.dataUrl}
          alt={current.name}
          className="manual-image"
        />
        <div className="manual-image-name">{current.name}</div>
      </div>

      <div className="manual-date-form">
        <label className="form-label">Capture Date</label>
        <input
          className={`form-input date-input ${error ? 'input-error' : ''}`}
          type="date"
          value={manualDate}
          onChange={e => { setManualDate(e.target.value); setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter') handleConfirm(); }}
        />
        {error && <span className="input-error-msg">{error}</span>}
        <button className="confirm-date-btn" onClick={handleConfirm}>
          Confirm Date →
        </button>
      </div>
    </div>
  );
}

// ─── Reference Image + Done View ───────────────────────────────────────────────
function ReferenceImageView() {
  const { state } = useApp();
  const { referenceImage, workflowStep, savedOutputPath } = state;

  if (workflowStep === 'done') {
    return (
      <div className="workspace-content done-view">
        <div className="done-check">✓</div>
        <h2 className="done-title">Metadata Saved!</h2>
        <p className="done-path">{savedOutputPath}</p>
        <button
          className="reveal-btn"
          onClick={() => window.electronAPI.showItemInFolder(savedOutputPath)}
        >
          Show in Finder / Explorer
        </button>
      </div>
    );
  }

  return (
    <div className="workspace-content reference-view">
      <h3 className="workspace-section-title">Reference Image — Present_Neutral</h3>
      <p className="reference-hint">Use this image to identify participant details for the form.</p>
      {referenceImage ? (
        <div className="reference-image-wrapper">
          <img
            src={referenceImage.dataUrl}
            alt={referenceImage.name}
            className="reference-image"
          />
          <div className="reference-filename">{referenceImage.name}</div>
        </div>
      ) : (
        <div className="reference-placeholder">Loading reference image…</div>
      )}
    </div>
  );
}

// ─── Extracting Loader ─────────────────────────────────────────────────────────
function ExtractingView() {
  return (
    <div className="workspace-content extracting-view">
      <span className="spinner large" />
      <h3>Extracting EXIF metadata…</h3>
      <p>Scanning up to 16 images in the Historical folder via ExifTool</p>
    </div>
  );
}

// ─── Main Workspace Router ─────────────────────────────────────────────────────
export default function Workspace() {
  const { state } = useApp();
  const { workflowStep } = state;

  if (workflowStep === 'idle') return <ImageListView />;
  if (workflowStep === 'extracting') return <ExtractingView />;
  if (workflowStep === 'manual_date') return <ManualDateStep />;
  if (workflowStep === 'form' || workflowStep === 'done') return <ReferenceImageView />;
  return <ImageListView />;
}
