import React from 'react';
import { useApp } from './store/AppContext';
import DropZone from './components/DropZone';
import Sidebar from './components/Sidebar';
import Workspace from './components/Workspace';
import MetadataPanel from './components/MetadataPanel';
import Notification from './components/Notification';

function TitleBar() {
  const { state, dispatch } = useApp();
  const handleReset = () => {
    if (window.confirm('Return to the drop zone? Unsaved progress will be lost.')) {
      dispatch({ type: 'RESET' });
    }
  };
  return (
    <div className="titlebar">
      <div className="titlebar-left">
        <span className="titlebar-brand">◈ MetaForge</span>
        {state.rootPath && (
          <span className="titlebar-path">{state.rootPath}</span>
        )}
      </div>
      <div className="titlebar-right">
        {state.phase !== 'dropzone' && (
          <button className="titlebar-btn" onClick={handleReset}>⊕ New Session</button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { state } = useApp();

  return (
    <div className="app-root">
      <TitleBar />
      <Notification />
      {state.phase === 'dropzone' ? (
        <DropZone />
      ) : (
        <div className="main-layout">
          <Sidebar />
          <Workspace />
          <MetadataPanel />
        </div>
      )}
    </div>
  );
}
