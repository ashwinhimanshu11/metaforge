import React, { useState, useCallback } from 'react';
import { useApp } from '../store/AppContext';

// ── Icons ─────────────────────────────────────────────────────────────────────
function FolderIcon({ open }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
      {open ? (
        <>
          <path d="M1 4h12v8a1 1 0 01-1 1H2a1 1 0 01-1-1V4z" fill="currentColor" opacity=".2" />
          <path d="M1 4h12v1H1V4zm0 0V3a1 1 0 011-1h3.5l1 1.5H12a1 1 0 011 1" stroke="currentColor" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M1 3a1 1 0 011-1h3.5l1 1.5H12a1 1 0 011 1V11a1 1 0 01-1 1H2a1 1 0 01-1-1V3z" fill="currentColor" opacity=".15" stroke="currentColor" strokeWidth="1" />
        </>
      )}
    </svg>
  );
}

function FileIcon({ extension }) {
  const isImage = ['.jpg','.jpeg','.png','.webp','.tiff','.tif','.bmp','.heic','.heif'].includes(extension);
  const color = isImage ? '#7eb8f7' : '#aaa';
  return (
    <svg width="12" height="14" viewBox="0 0 12 14" fill="none" style={{ flexShrink: 0, color }}>
      <path d="M1 1h7l3 3v9a1 1 0 01-1 1H2a1 1 0 01-1-1V2a1 1 0 011-1z" stroke="currentColor" strokeWidth="1" fill="currentColor" fillOpacity=".1" />
      <path d="M8 1v3h3" stroke="currentColor" strokeWidth="1" />
      {isImage && <rect x="2.5" y="7" width="7" height="5" rx="0.5" fill="currentColor" opacity=".3" />}
    </svg>
  );
}

// ── Single Tree Node ───────────────────────────────────────────────────────────
function TreeNode({ node, depth = 0, rootPath }) {
  const { state, dispatch } = useApp();
  const [expanded, setExpanded] = useState(depth < 2);
  const isSelected = state.selectedNode?.id === node.id;
  const isBatch = state.batchFolder?.path === node.path;

  const handleClick = useCallback(() => {
    dispatch({ type: 'SELECT_NODE', payload: node });
    if (node.type === 'folder') setExpanded(prev => !prev);
  }, [dispatch, node]);

  const handleSetBatch = useCallback(async (e) => {
    e.stopPropagation();
    dispatch({ type: 'SET_BATCH_FOLDER', payload: node });
    // Trigger validation immediately
    const result = await window.electronAPI.validateBatchFolder(node.path);
    dispatch({ type: 'SET_VALIDATION', payload: result });
  }, [dispatch, node]);

  const indent = depth * 14;

  return (
    <div className="tree-node-wrapper">
      <div
        className={`tree-node ${isSelected ? 'selected' : ''} ${isBatch ? 'batch-marker' : ''}`}
        style={{ paddingLeft: `${8 + indent}px` }}
        onClick={handleClick}
        title={node.relativePath}
      >
        {node.type === 'folder' ? (
          <>
            <span className={`chevron ${expanded ? 'open' : ''}`}>›</span>
            <span className="node-icon"><FolderIcon open={expanded} /></span>
          </>
        ) : (
          <>
            <span className="chevron-placeholder" />
            <span className="node-icon"><FileIcon extension={node.extension} /></span>
          </>
        )}
        <span className={`node-name ${node.isImage ? 'image-file' : ''}`}>{node.name}</span>
        {node.type === 'folder' && (
          <button
            className={`set-batch-btn ${isBatch ? 'active' : ''}`}
            onClick={handleSetBatch}
            title="Set as Batch Folder"
          >
            {isBatch ? '✓' : '⌖'}
          </button>
        )}
      </div>

      {node.type === 'folder' && expanded && node.children?.length > 0 && (
        <div className="tree-children">
          {node.children.map(child => (
            <TreeNode key={child.id} node={child} depth={depth + 1} rootPath={rootPath} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Sidebar Root ───────────────────────────────────────────────────────────────
export default function Sidebar() {
  const { state, dispatch } = useApp();

  const handleChangeRoot = async () => {
    const folderPath = await window.electronAPI.openFolderDialog();
    if (!folderPath) return;
    const result = await window.electronAPI.scanFolder(folderPath);
    dispatch({ type: 'SET_ROOT', payload: result });
  };

  const refreshTree = async () => {
    if (!state.rootPath) return;
    const result = await window.electronAPI.scanFolder(state.rootPath);
    dispatch({ type: 'UPDATE_TREE', payload: result });
  };

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <span className="sidebar-title">EXPLORER</span>
        <div className="sidebar-actions">
          <button className="icon-btn" onClick={refreshTree} title="Refresh">↺</button>
          <button className="icon-btn" onClick={handleChangeRoot} title="Open Folder">⊞</button>
        </div>
      </div>

      <div className="sidebar-root-label" title={state.rootPath}>
        <span className="root-icon">◈</span>
        <span className="root-name">{state.rootPath?.split(/[\\/]/).pop() || 'No folder'}</span>
      </div>

      <div className="sidebar-tree">
        {state.tree ? (
          <TreeNode node={state.tree} depth={0} rootPath={state.rootPath} />
        ) : (
          <div className="tree-empty">No folder loaded</div>
        )}
      </div>

      <div className="sidebar-footer">
        <span>{state.allImages.length} images found</span>
      </div>
    </div>
  );
}
