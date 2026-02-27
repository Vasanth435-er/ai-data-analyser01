import React, { useState, useRef } from "react";

export default function MultiSourceMerge({ mergeKeys, setMergeKeys, mergeType, setMergeType, keepCommonCols, setKeepCommonCols, onMerge, loading, commonColumns, onPreviewSummary }) {
  // Dropdown with checkboxes for common columns (like Google Ads account selector)
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  React.useEffect(() => {
    function handleClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [dropdownOpen]);

  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 16,
        boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
        padding: "32px 28px 24px 28px",
        margin: "32px 0 0 0",
        maxWidth: 900,
        width: "100%",
      }}
    >
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 700, marginBottom: 8, color: '#2563eb' }}>Merge Keys</div>
      <div style={{ marginBottom: 12, position: 'relative', minWidth: 220, maxWidth: 600 }} ref={dropdownRef}>
        <button
          type="button"
          style={{
            width: '100%',
            minHeight: 44,
            background: '#fff',
            color: '#111',
            border: '2px solid #111',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 16,
            fontWeight: 600,
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexWrap: 'wrap', // ensures tags wrap to next line
            gap: 8,
            alignItems: 'flex-start', // aligns tags to top for multi-line
            maxHeight: 80, // limit height, allow wrapping
            overflowY: 'auto', // scroll if too many tags
          }}
          onClick={() => setDropdownOpen(v => !v)}
        >
          {mergeKeys.length === 0 ? (
            <span style={{ color: '#111' }}>Select columns...</span>
          ) : (
            mergeKeys.map((col, i) => (
              <span key={i} style={{ background: '#111', color: '#fff', borderRadius: 12, padding: '2px 10px', fontWeight: 600, fontSize: 15 }}>{col}</span>
            ))
          )}
          <span style={{ marginLeft: 'auto', fontSize: 18, color: '#888' }}>{dropdownOpen ? '▲' : '▼'}</span>
        </button>
        {dropdownOpen && (
          <div style={{
            position: 'absolute',
            top: 48,
            left: 0,
            width: '100%',
            background: '#fff',
            border: '2px solid #111',
            borderRadius: 8,
            boxShadow: '0 2px 16px rgba(0,0,0,0.08)',
            zIndex: 20,
            maxHeight: 220,
            overflowY: 'auto',
            padding: 8,
          }}>
            {commonColumns && commonColumns.length > 0 ? (
              commonColumns.map((col, i) => (
                <label key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', cursor: 'pointer', fontSize: 15 }}>
                  <input
                    type="checkbox"
                    checked={mergeKeys.includes(col)}
                    onChange={e => {
                      if (e.target.checked) setMergeKeys([...mergeKeys, col]);
                      else setMergeKeys(mergeKeys.filter(k => k !== col));
                    }}
                    style={{ accentColor: '#2563eb', width: 16, height: 16 }}
                  />
                  {col}
                </label>
              ))
            ) : (
              <span style={{ color: '#888' }}>No common columns</span>
            )}
          </div>
        )}
      </div>
      <div style={{ marginBottom: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 16, color: '#2563eb' }}>Select Merge Type</span>
        <select value={mergeType} onChange={e => setMergeType(e.target.value)} style={{
          marginLeft: 12,
          padding: '8px 12px',
          borderRadius: 8,
          border: '2px solid #2563eb',
          fontSize: 15,
          fontWeight: 600,
          color: '#111',
          background: '#fff',
          cursor: 'pointer',
          transition: 'border-color 0.2s',
        }}>
          <option value="inner">inner</option>
          <option value="outer">outer</option>
          <option value="left">left</option>
          <option value="right">right</option>
        </select>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
        <input type="checkbox" checked={keepCommonCols} onChange={e => setKeepCommonCols(e.target.checked)} style={{ accentColor: '#2563eb', width: 16, height: 16, cursor: 'pointer' }} /> 
        <span style={{ fontWeight: 500, color: '#111' }}>Keep only common columns</span>
      </label>
      <div style={{ marginTop: 18, display: 'flex', gap: 12 }}>
        <button
          style={{
            background: '#2563eb',
            color: '#fff',
            padding: '10px 24px',
            borderRadius: 8,
            fontWeight: 700,
            fontSize: 16,
            border: 'none',
            boxShadow: '0 2px 8px rgba(37, 99, 235, 0.24)',
            cursor: loading || mergeKeys.length === 0 ? 'not-allowed' : 'pointer',
            transition: 'background 0.15s, box-shadow 0.15s',
            outline: 'none',
            opacity: loading || mergeKeys.length === 0 ? 0.6 : 1,
          }}
          onClick={onMerge}
          disabled={loading || mergeKeys.length === 0}
          onMouseEnter={e => !loading && mergeKeys.length > 0 && (e.currentTarget.style.background = '#1d4ed8')}
          onMouseLeave={e => (e.currentTarget.style.background = '#2563eb')}
        >
          Preview Merge
        </button>
        <button
          style={{
            background: '#2563eb',
            color: '#fff',
            padding: '10px 24px',
            borderRadius: 8,
            fontWeight: 700,
            fontSize: 16,
            border: 'none',
            boxShadow: '0 2px 8px rgba(37, 99, 235, 0.24)',
            cursor: loading || mergeKeys.length === 0 ? 'not-allowed' : 'pointer',
            transition: 'background 0.15s, box-shadow 0.15s',
            outline: 'none',
            opacity: loading || mergeKeys.length === 0 ? 0.6 : 1,
          }}
          onClick={onPreviewSummary}
          disabled={loading || mergeKeys.length === 0}
          onMouseEnter={e => !loading && mergeKeys.length > 0 && (e.currentTarget.style.background = '#1d4ed8')}
          onMouseLeave={e => (e.currentTarget.style.background = '#2563eb')}
        >
          Preview Summary
        </button>
      </div>
    </div>
    </div>
  );
}
