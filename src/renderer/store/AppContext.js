import React, { createContext, useContext, useReducer } from 'react';

// ─── State Shape ─────────────────────────────────────────────────────────────
const initialState = {
  phase: 'dropzone',          // 'dropzone' | 'explorer' | 'workflow'
  rootPath: null,
  tree: null,
  allImages: [],
  selectedNode: null,         // currently selected file/folder in tree
  batchFolder: null,          // validated batch folder node
  validation: null,           // { valid, found, missing, subfolders }
  referenceImage: null,       // { name, path, dataUrl }
  workflowStep: 'idle',       // 'idle' | 'extracting' | 'manual_date' | 'form' | 'done'
  historicalDates: {},        // { filename: "YYYY-MM-DDT00:00:00" }
  missingDateQueue: [],       // images needing manual date entry
  currentMissingIndex: 0,
  metadata: {
    country: '',
    date_of_birth: '',
    gender: '',
    ethnicity: '',
    device_os: '',
  },
  notification: null,         // { type: 'success'|'error'|'info', message }
  savedOutputPath: null,
};

// ─── Actions ─────────────────────────────────────────────────────────────────
function reducer(state, action) {
  switch (action.type) {
    case 'SET_ROOT':
      return {
        ...state,
        phase: 'explorer',
        rootPath: action.payload.rootPath,
        tree: action.payload.tree,
        allImages: action.payload.allImages,
        selectedNode: null,
        batchFolder: null,
        validation: null,
        workflowStep: 'idle',
      };

    case 'SELECT_NODE':
      return { ...state, selectedNode: action.payload };

    case 'SET_BATCH_FOLDER':
      return { ...state, batchFolder: action.payload };

    case 'SET_VALIDATION':
      return { ...state, validation: action.payload };

    case 'SET_REFERENCE_IMAGE':
      return { ...state, referenceImage: action.payload };

    case 'SET_WORKFLOW_STEP':
      return { ...state, workflowStep: action.payload };

    case 'SET_HISTORICAL_DATES':
      return {
        ...state,
        historicalDates: action.payload.foundDates,
        missingDateQueue: action.payload.missingQueue,
        currentMissingIndex: 0,
      };

    case 'RESOLVE_MISSING_DATE': {
      const { filename, date } = action.payload;
      const updated = { ...state.historicalDates, [filename]: `${date}T00:00:00` };
      const nextIndex = state.currentMissingIndex + 1;
      const done = nextIndex >= state.missingDateQueue.length;
      return {
        ...state,
        historicalDates: updated,
        currentMissingIndex: nextIndex,
        workflowStep: done ? 'form' : 'manual_date',
      };
    }

    case 'UPDATE_METADATA':
      return {
        ...state,
        metadata: { ...state.metadata, ...action.payload },
      };

    case 'UPDATE_TREE':
      return {
        ...state,
        tree: action.payload.tree,
        allImages: action.payload.allImages,
      };

    case 'SET_NOTIFICATION':
      return { ...state, notification: action.payload };

    case 'CLEAR_NOTIFICATION':
      return { ...state, notification: null };

    case 'SET_SAVED_OUTPUT':
      return { ...state, savedOutputPath: action.payload, workflowStep: 'done' };

    case 'RESET':
      return { ...initialState };

    default:
      return state;
  }
}

// ─── Context ─────────────────────────────────────────────────────────────────
const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
