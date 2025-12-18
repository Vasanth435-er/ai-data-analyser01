

import React, { useContext, useRef } from "react";
import { SelectionContext } from "../SelectionContext";

export default function MultiSourceSidebar({ csvFiles, gcsFiles, onRemoveCsv, onRemoveGcs, onAddCsvFiles, onAddGcsFile, setCsvFiles, setGcsFiles }) {
  const { persona, setPersona, selectionType, setSelectionType } = useContext(SelectionContext);
  const csvInputRef = useRef();
  const dropRef = useRef();
  const [selectedSources, setSelectedSources] = React.useState([]);

  // Source options for multi-source selection
  const sourceOptions = [
    { label: "Upload CSV/Excel", value: "csv" },
    { label: "Google Ads API", value: "ads" },
    { label: "From Google Cloud", value: "gcs" }
  ];

  // Handle button selection
  function handleSourceButton(value) {
    if (!selectedSources.includes(value)) {
      setSelectedSources([...selectedSources, value]);
      if (value === "csv") csvInputRef.current.click();
      if (value === "gcs") handleGcsPicker();
    }
  }

  // Remove source chip
  function handleRemoveSource(value) {
    setSelectedSources(selectedSources.filter(v => v !== value));
    if (value === "csv") setCsvFiles([]);
    if (value === "gcs") setGcsFiles([]);
    // For ads, no action needed
  }

  // Drag-and-drop for CSV
  function handleDrop(e) {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.csv') || f.name.endsWith('.xls') || f.name.endsWith('.xlsx'));
    if (files.length) onAddCsvFiles(files);
  }
  function handleDragOver(e) {
    e.preventDefault();
  }

  // Simulate GCS file picker (replace with real picker in prod)
  function handleGcsPicker() {
    const fakeName = `2025-11-07T09-23-45.csv`;
    if (!gcsFiles.includes(fakeName)) onAddGcsFile(fakeName);
  }

  // Reset sources when switching selection type from sidebar
  function handleSelectionTypeChange(type) {
    setSelectionType(type);
    setCsvFiles([]);
    setGcsFiles([]);
    setSelectedSources([]);
  }

  return (
    <aside style={{ width: 280, background: '#eaf0fa', padding: 24, borderRight: '1px solid #ddd' }}>
      <div style={{ fontWeight: 700, fontSize: 20, marginBottom: 18 }}>Data Source Options</div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Select AI Persona</div>
        <select value={persona} onChange={e => setPersona(e.target.value)} style={{ width: '100%', padding: 8 }}>
          <option>Business Analyst</option>
          <option>Data Scientist</option>
          <option>Executive</option>
          <option>Marketing Manager</option>
        </select>
      </div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Choose AI Role</div>
        <select style={{ width: '100%', padding: 8 }} defaultValue="Business Analyst">
          <option>Business Analyst</option>
          <option>Data Scientist</option>
          <option>Executive</option>
          <option>Marketing Manager</option>
        </select>
      </div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Choose Selection Type</div>
        <label style={{ display: 'block', marginBottom: 4 }}>
          <input type="radio" checked={selectionType === 'single'} onChange={() => handleSelectionTypeChange('single')} /> Single Data Source
        </label>
        <label style={{ display: 'block' }}>
          <input type="radio" checked={selectionType === 'multi'} onChange={() => handleSelectionTypeChange('multi')} /> Multiple Data Sources
        </label>
      </div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 700, fontSize: 18, color: '#222', marginBottom: 8 }}>Multi-Source Data Selection</div>
        <div style={{ marginBottom: 8 }}>
          <span style={{ fontWeight: 600, color: '#222', marginBottom: 8, display: 'block' }}>Choose Data Source</span>
          {sourceOptions.map(opt => (
            <button
              key={opt.value}
              style={{
                width: '100%',
                background: selectedSources.includes(opt.value) ? '#222' : '#fff',
                color: selectedSources.includes(opt.value) ? '#fff' : '#222',
                padding: '12px 0',
                borderRadius: 4,
                border: '1px solid #222',
                fontWeight: 700,
                fontSize: 16,
                marginBottom: 8,
                cursor: selectedSources.includes(opt.value) ? 'not-allowed' : 'pointer',
                opacity: selectedSources.includes(opt.value) ? 0.6 : 1
              }}
              disabled={selectedSources.includes(opt.value)}
              onClick={() => handleSourceButton(opt.value)}
            >
              {opt.label}
            </button>
          ))}
          <div style={{ marginTop: 8 }}>
            {/* Show chips for selected sources */}
            {selectedSources.map((src, i) => {
              let chipLabel = sourceOptions.find(opt => opt.value === src)?.label || src;
              return (
                <span key={src} style={{ background: '#111', color: '#fff', padding: '8px 18px', borderRadius: 16, marginRight: 8, display: 'inline-block', fontWeight: 700, fontSize: 15 }}>
                  {chipLabel} <button style={{ background: 'none', border: 'none', color: '#fff', marginLeft: 8, cursor: 'pointer', fontWeight: 700, fontSize: 18 }} onClick={() => handleRemoveSource(src)}>×</button>
                </span>
              );
            })}
          </div>
          {/* CSV file input (hidden) */}
          <input type="file" multiple accept=".csv,.xls,.xlsx" style={{ display: 'none' }} ref={csvInputRef} onChange={e => onAddCsvFiles(Array.from(e.target.files))} />
          {/* Drag-and-drop area for CSV */}
          {selectedSources.includes("csv") && (
            <div
              ref={dropRef}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              style={{ background: '#f3f4f6', border: '2px dashed #bbb', borderRadius: 12, padding: 12, textAlign: 'center', color: '#888', fontSize: 14, marginTop: 8, marginBottom: 8 }}
            >
              Drag and drop files here
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
