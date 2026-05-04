import React, { useState } from 'react';
import { useApp } from '../store/AppContext';

const ETHNICITY_OPTIONS = [
  'Arab',
  'Black or African American',
  'East Asian',
  'Hispanic or Latino',
  'Middle Eastern',
  'Native American or Alaska Native',
  'Pacific Islander',
  'South Asian',
  'Southeast Asian',
  'White or Caucasian',
  'Mixed / Multiracial',
  'Other',
  'Prefer not to say',
];

const GENDER_OPTIONS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

function FormField({ label, required, children, hint }) {
  return (
    <div className="form-field">
      <label className="form-label">
        {label}
        {required && <span className="required-star">*</span>}
      </label>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

export default function MetadataPanel() {
  const { state, dispatch } = useApp();
  const { metadata, workflowStep, batchFolder, historicalDates, referenceImage } = state;
  const [saving, setSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});

  const isActive = workflowStep === 'form' || workflowStep === 'done';
  const isDone = workflowStep === 'done';

  const update = (field, value) => {
    dispatch({ type: 'UPDATE_METADATA', payload: { [field]: value } });
    setValidationErrors(prev => ({ ...prev, [field]: undefined }));
  };

  const validate = () => {
    const errors = {};
    if (!metadata.country.trim()) errors.country = 'Required';
    if (!/^\d{4}-\d{2}$/.test(metadata.date_of_birth)) errors.date_of_birth = 'Format: YYYY-MM';
    if (!metadata.gender) errors.gender = 'Required';
    if (!metadata.ethnicity) errors.ethnicity = 'Required';
    if (!metadata.device_os.trim()) errors.device_os = 'Required';
    return errors;
  };

  const handleSave = async () => {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    setSaving(true);
    try {
      const pose = batchFolder
        ? (await window.electronAPI.listFolder(batchFolder.path))
            .find(e => e.isDirectory && (e.name === 'Pose_Variation_A' || e.name === 'Pose_Variation_B'))
        : null;

      const finalMetadata = {
        batch_folder: batchFolder?.name || '',
        country: metadata.country.toUpperCase().trim(),
        date_of_birth: metadata.date_of_birth,
        gender: metadata.gender,
        ethnicity: metadata.ethnicity,
        device_os: metadata.device_os.trim(),
        historic_capture_dates: historicalDates,
        pose_variation: pose?.name || null,
        reference_image: referenceImage?.name || null,
        generated_at: new Date().toISOString(),
      };

      const result = await window.electronAPI.saveMetadataJson(batchFolder.path, finalMetadata);
      dispatch({ type: 'SET_SAVED_OUTPUT', payload: result.outputPath });
      dispatch({ type: 'SET_NOTIFICATION', payload: { type: 'success', message: 'metadata.json saved successfully!' } });
    } catch (err) {
      dispatch({ type: 'SET_NOTIFICATION', payload: { type: 'error', message: err.message } });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`metadata-panel ${!isActive && workflowStep !== 'idle' ? 'dimmed' : ''}`}>
      <div className="metadata-header">
        <span className="metadata-icon">⊞</span>
        <span className="metadata-title">METADATA</span>
      </div>

      {!batchFolder && (
        <div className="panel-notice">
          Select a batch folder to begin
        </div>
      )}

      <div className="metadata-form">
        <FormField label="Country" required hint="ISO 3166-1 alpha-2 (e.g. DE, US, IN)">
          <input
            className={`form-input ${validationErrors.country ? 'input-error' : ''}`}
            type="text"
            maxLength={2}
            value={metadata.country}
            onChange={e => update('country', e.target.value.toUpperCase())}
            placeholder="DE"
            disabled={isDone}
          />
          {validationErrors.country && <span className="input-error-msg">{validationErrors.country}</span>}
        </FormField>

        <FormField label="Date of Birth" required hint="Format: YYYY-MM">
          <input
            className={`form-input ${validationErrors.date_of_birth ? 'input-error' : ''}`}
            type="text"
            value={metadata.date_of_birth}
            onChange={e => update('date_of_birth', e.target.value)}
            placeholder="1985-07"
            disabled={isDone}
          />
          {validationErrors.date_of_birth && <span className="input-error-msg">{validationErrors.date_of_birth}</span>}
        </FormField>

        <FormField label="Gender" required>
          <div className="radio-group">
            {GENDER_OPTIONS.map(opt => (
              <label key={opt} className={`radio-label ${metadata.gender === opt ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="gender"
                  value={opt}
                  checked={metadata.gender === opt}
                  onChange={() => update('gender', opt)}
                  disabled={isDone}
                />
                {opt}
              </label>
            ))}
          </div>
          {validationErrors.gender && <span className="input-error-msg">{validationErrors.gender}</span>}
        </FormField>

        <FormField label="Ethnicity" required>
          <select
            className={`form-select ${validationErrors.ethnicity ? 'input-error' : ''}`}
            value={metadata.ethnicity}
            onChange={e => update('ethnicity', e.target.value)}
            disabled={isDone}
          >
            <option value="">Select ethnicity…</option>
            {ETHNICITY_OPTIONS.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
          {validationErrors.ethnicity && <span className="input-error-msg">{validationErrors.ethnicity}</span>}
        </FormField>

        <FormField label="Device OS" required hint="e.g. Android 13, iOS 16">
          <input
            className={`form-input ${validationErrors.device_os ? 'input-error' : ''}`}
            type="text"
            value={metadata.device_os}
            onChange={e => update('device_os', e.target.value)}
            placeholder="Android 13"
            disabled={isDone}
          />
          {validationErrors.device_os && <span className="input-error-msg">{validationErrors.device_os}</span>}
        </FormField>

        {/* Historical dates summary */}
        {Object.keys(historicalDates).length > 0 && (
          <div className="dates-summary">
            <div className="dates-summary-header">
              Historic Capture Dates
              <span className="count-badge">{Object.keys(historicalDates).length}</span>
            </div>
            <div className="dates-list">
              {Object.entries(historicalDates).map(([file, date]) => (
                <div key={file} className="date-entry">
                  <span className="date-file">{file}</span>
                  <span className="date-value">{date.split('T')[0]}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="metadata-footer">
        {workflowStep === 'form' && (
          <button
            className={`save-btn ${saving ? 'loading' : ''}`}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? <><span className="spinner small" /> Saving…</> : '💾 Save metadata.json'}
          </button>
        )}
        {isDone && (
          <div className="save-success">
            <span>✓</span> Saved to batch folder
          </div>
        )}
      </div>
    </div>
  );
}
