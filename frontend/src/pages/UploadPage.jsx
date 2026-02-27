import React, { useContext, useState, useRef, useEffect } from "react";
import Papa from 'papaparse';
import ReactMarkdown from 'react-markdown';
import { Card, Button, Text } from "@dentsu-ui/components";
import { SelectionContext } from "../SelectionContext";
import GeminiChatBox from "../components/GeminiChatBox";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

const compactButton = {
  fontSize: 13,
  padding: "6px 14px",
  borderRadius: 6,
  border: "none",
  backgroundColor: "#1a237e",
  color: "#fff",
  cursor: "pointer",
  boxShadow: "0 2px 8px rgba(26, 35, 126, 0.2)",
  transition: "all 0.3s ease",
  fontWeight: 600,
  height: 32,
};

const disabledButton = {
  ...compactButton,
  opacity: 0.6,
  cursor: "not-allowed",
};

export default function UploadPage({ multiSources = [], setPreviewData }) {
  const { selectionType, persona } = useContext(SelectionContext);

  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeButton, setActiveButton] = useState(null); // 'fetch' | 'summarize' | null
  const [summary, setSummary] = useState("");
  const [geminiSummary, setGeminiSummary] = useState("");
  const [preview, setPreview] = useState("");
  const [fullCsv, setFullCsv] = useState("");
  const [rowCount, setRowCount] = useState(0);
  const [colCount, setColCount] = useState(0);
  const [verifiedMetrics, setVerifiedMetrics] = useState(null);
  // Read full file as CSV and set row/col counts
  useEffect(() => {
    async function readFullCsv() {
      if (files && files[0]) {
        const text = await files[0].text();
        setFullCsv(text);
        try {
          const parsed = Papa.parse(text, { header: false, skipEmptyLines: true });
          setRowCount(parsed.data.length - 1);
          setColCount(parsed.data[0]?.length || 0);
        } catch {
          setRowCount(0);
          setColCount(0);
        }
      } else {
        setFullCsv(preview);
        try {
          const parsed = Papa.parse(preview, { header: false, skipEmptyLines: true });
          setRowCount(parsed.data.length - 1);
          setColCount(parsed.data[0]?.length || 0);
        } catch {
          setRowCount(0);
          setColCount(0);
        }
      }
    }
    readFullCsv();
  }, [files, preview]);

  const inputRef = useRef(null);

  const handleFileChange = (e) => {
    const selected = e.target.files;
    console.log("Selected Files:", selected);

    if (!selected || selected.length === 0) return;

    setFiles(Array.from(selected));
    setSummary("");
    setPreview("");
  };

  // Fetch preview only
  const handleFetchPreview = async () => {
    if (!files || files.length === 0) return;
    setLoading(true);
    setActiveButton('fetch');
    setPreview("");
    setSummary("");
    setGeminiSummary("");
    try {
      const fd = new FormData();
      for (let f of files) {
        fd.append("file", f);
      }
      const res = await fetch(`${API_BASE}/api/upload/preview`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const j = await res.json();
      if (j.error) {
        setPreview(`Error: ${j.error}`);
        if (setPreviewData) setPreviewData(null);
      } else {
        setPreview(j.preview_text || "");
        // Parse preview into columns/rows for merging
        if (setPreviewData && j.preview_text) {
          // Use PapaParse for robust CSV/TSV parsing
          const parsed = Papa.parse(j.preview_text, { header: true, skipEmptyLines: true });
          if (parsed.data && parsed.data.length > 0) {
            const headers = parsed.meta.fields || Object.keys(parsed.data[0]);
            setPreviewData({ columns: headers, rows: parsed.data });
          } else {
            setPreviewData(null);
          }
        }
      }
    } catch (err) {
      console.error(err);
      setPreview("Preview fetch failed — backend not reachable");
      if (setPreviewData) setPreviewData(null);
    } finally {
      setLoading(false);
      setActiveButton(null);
    }
  };

  // Summarize after preview
  const handleSummarize = async () => {
    if (!files || files.length === 0) return;
    setLoading(true);
    setActiveButton('summarize');
    setSummary("");
    setGeminiSummary("");
    try {
      const fd = new FormData();
      for (let f of files) {
        fd.append("file", f);
      }
      const res = await fetch(`${API_BASE}/api/upload/summary`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const j = await res.json();
      if (j.error) {
        setSummary(`Error: ${j.error}`);
        setGeminiSummary("");
        setVerifiedMetrics(null);
      } else {
        setSummary(j.summary || "(no summary)");
        setGeminiSummary(j.gemini_summary || "");
        setVerifiedMetrics(j.verified_metrics || null);
      }
    } catch (err) {
      console.error(err);
      setSummary("Summarize failed — backend not reachable");
    } finally {
      setLoading(false);
      setActiveButton(null);
    }
  };

  const resetAll = () => {
    if (inputRef.current) inputRef.current.value = null;
    setFiles(null);
    setPreview("");
    setSummary("");
    setGeminiSummary("");
  };


  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", width: "100%" }}>
      <div style={{
        width: "100%",
        maxWidth: 900,
        border: "none",
        borderRadius: 12,
        padding: 0,
        fontFamily: "Inter, Arial, sans-serif",
        fontSize: 13,
        background: "#fff",
        boxShadow: "0 4px 20px rgba(26, 35, 126, 0.1)",
        overflow: "hidden",
      }}>
        {/* Header Section */}
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 0,
          background: "linear-gradient(135deg, #1a237e 0%, #283593 50%, #3f51b5 100%)",
          padding: "32px 40px",
          color: "#fff",
        }}>
          <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: -0.5 }}>
            Upload & Analyze
          </h2>
        </div>

        {/* Info Section */}
        <div style={{ marginBottom: 8, paddingLeft: 40, paddingRight: 40, paddingTop: 24 }}>
          <span style={{ fontSize: 12, color: "#666" }}>
            Mode: {selectionType === "single" ? "Single Data Source" : "Multiple Data Sources"}
          </span>
        </div>

        {/* Show selected sources in multi-source mode */}
        {selectionType === "multiple" && multiSources && multiSources.length > 0 && (
          <div style={{ marginBottom: 8, paddingLeft: 40, paddingRight: 40 }}>
            <span style={{ fontSize: 12, color: "#666" }}>
              <strong>Selected Sources:</strong> {multiSources.map(s => {
                if (s === 'upload') return 'CSV/Excel';
                if (s === 'googleads') return 'Google Ads';
                if (s === 'gcs') return 'Google Cloud';
                return s;
              }).join(' • ')}
            </span>
          </div>
        )}

        <input
          id="file-input"
          ref={inputRef}
          type="file"
          accept=".csv,text/csv,.xls,application/vnd.ms-excel,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple={selectionType === "multiple"}
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        {/* Controls */}
        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "flex-end",
          padding: "24px 40px",
          borderBottom: "1px solid #e0e0e0",
          marginBottom: 0,
        }}>
          <div style={{ display: "flex", gap: 6, flexDirection: "column" }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "#333" }}>Upload</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => inputRef.current && inputRef.current.click()}
                style={compactButton}
              >
                Choose File
              </button>
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 6, flexDirection: "column" }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "#333" }}>Actions</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                disabled={!files || (loading && activeButton === 'fetch')}
                onClick={handleFetchPreview}
                style={!files || (loading && activeButton === 'fetch') ? disabledButton : compactButton}
              >
                {loading && activeButton === 'fetch' ? "Processing..." : "Fetch Preview"}
              </button>
              <button
                disabled={!files || (loading && activeButton === 'summarize') || !preview}
                onClick={handleSummarize}
                style={!files || (loading && activeButton === 'summarize') || !preview ? disabledButton : compactButton}
              >
                {loading && activeButton === 'summarize' ? "Processing..." : "Summarize"}
              </button>
              <button
                onClick={resetAll}
                style={compactButton}
              >
                Reset Output
              </button>
            </div>
          </div>
        </div>

        {/* File upload display */}
        <div style={{
          marginTop: 12,
          marginLeft: 20,
          marginRight: 20,
          marginBottom: 24,
          border: '2px dashed #1a237e',
          borderRadius: 12,
          padding: 32,
          textAlign: 'center',
          backgroundColor: '#f8f9fa',
          cursor: 'pointer',
          transition: 'all 0.3s ease',
        }}
          onClick={() => inputRef.current && inputRef.current.click()}
          onMouseOver={e => {
            e.currentTarget.style.borderColor = '#0d1d6f';
            e.currentTarget.style.backgroundColor = '#f0f3ff';
          }}
          onMouseOut={e => {
            e.currentTarget.style.borderColor = '#1a237e';
            e.currentTarget.style.backgroundColor = '#f8f9fa';
          }}
        >
          <div style={{ fontSize: 48, marginBottom: 12 }}>📤</div>
          {files && files.length > 0 ? (
            <>
              <p style={{ fontSize: 18, fontWeight: 700, color: '#000', marginBottom: 4 }}>
                ✓ {files.length} {files.length === 1 ? 'file' : 'files'} selected
              </p>
              <p style={{ fontSize: 14, color: '#666', margin: 0, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {files.length === 1 ? files[0].name : files.map(f => f.name).join(', ')}
              </p>
            </>
          ) : (
            <>
              <p style={{ fontSize: 18, fontWeight: 700, color: '#111', marginBottom: 4 }}>
                Drag & drop your files here
              </p>
              <p style={{ fontSize: 14, color: '#666', margin: 0 }}>
                or click to browse — CSV, XLSX, XLS supported
              </p>
            </>
          )}
        </div>

        {/* Preview */}
        {preview && (
          <div style={{ marginTop: 12, marginLeft: 20, marginRight: 20, marginBottom: 24, width: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(26, 35, 126, 0.1)', border: '1px solid #e0e0e0', position: 'relative', overflow: 'hidden' }}>
            <div style={{ 
              background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
              padding: '16px 24px',
              color: '#fff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#fff' }}>
                Data Preview (full data)
              </h3>
              <button
                title="Download preview table"
                style={{ 
                  background: 'rgba(255,255,255,0.15)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  borderRadius: '50%',
                  width: 40,
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                }}
                onClick={() => {
                  const blob = new Blob([preview], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'preview.csv';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
                onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
              >
                <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="white"><path d="M12 4v12m0 0l-4-4m4 4l4-4" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="4" y="18" width="16" height="2" rx="1" fill="white"/></svg>
              </button>
            </div>
            <div style={{ overflowY: 'auto', overflowX: 'auto', width: '100%', maxHeight: 400, backgroundColor: '#fff' }}>
              <div style={{ minWidth: 900 }}>
                <CsvTablePreview csv={preview} />
              </div>
            </div>
          </div>
        )}

        {/* Summary */}
        {summary && (
          <div style={{ marginTop: 12, marginLeft: 20, marginRight: 20, marginBottom: 24, width: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(26, 35, 126, 0.1)', padding: 28, border: '1px solid #e0e0e0' }}>
            <div style={{ 
              background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
              padding: 20,
              borderRadius: 8,
              marginBottom: 20,
              color: '#fff',
            }}>
              <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 0, color: '#fff' }}>
                Data Summary
              </div>
            </div>
            <div style={{ fontSize: 16, color: '#333', marginBottom: 16, lineHeight: 1.8 }}>
              {typeof summary === 'string'
                ? (() => {
                    const firstSentence = summary.split(/[.|\n|\|]/)[0];
                    return firstSentence.trim();
                  })()
                : summary}
            </div>
            {verifiedMetrics && (
              <div style={{ marginTop: 8, marginBottom: 18, fontSize: 16, color: '#222', background: '#f8f9fa', borderRadius: 8, padding: 18, border: '1px solid #e0e0e0' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
                  {Object.entries(verifiedMetrics).map(([k, v]) => {
                    let displayValue = v;
                    if (typeof v === 'number') {
                      displayValue = Math.round(v).toLocaleString();
                    } else if (typeof v === 'string' && /^-?\d*\.?\d+$/.test(v)) {
                      const n = Number(v);
                      displayValue = isNaN(n) ? v : Math.round(n).toLocaleString();
                    }
                    return (
                      <div key={k} style={{ minWidth: 160, marginBottom: 6 }}>
                        <span style={{ color: '#666', fontSize: 14 }}>{k.replace(/_/g, ' ').replace('total ', 'Total ').replace('avg ', 'Avg. ')}</span><br />
                        <span style={{ fontWeight: 700, fontSize: 17, color: '#1a237e' }}>{displayValue !== null && displayValue !== undefined ? displayValue : '-'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Gemini */}
        {geminiSummary && (
          <div style={{ marginTop: 12, marginLeft: 20, marginRight: 20, marginBottom: 24, position: 'relative', width: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(26, 35, 126, 0.1)', border: '1px solid #e0e0e0', overflow: 'hidden' }}>
            <div style={{
              background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
              padding: 20,
              color: '#fff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 0, color: '#fff' }}>
                Gemini AI Insights
              </div>
              <button
                title="Copy summary"
                onClick={() => navigator.clipboard.writeText(geminiSummary)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  borderRadius: '50%',
                  width: 40,
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                }}
                onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
                onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
              >
                <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="white"><rect x="9" y="9" width="7" height="10" rx="2" stroke="white" strokeWidth="2"/><rect x="5" y="5" width="7" height="10" rx="2" fill="none" stroke="white" strokeWidth="2"/></svg>
              </button>
            </div>
            <div
              style={{
                background: "#fff",
                padding: 20,
                color: "#333",
                fontStyle: 'normal',
                borderRadius: 0,
                fontSize: 15,
                position: 'relative'
              }}
            >
              {(() => {
                let points = geminiSummary
                  .split(/\n|(?<=\.)\s+/)
                  .map(p => p.trim()
                    .replace(/^[-–—•]\s*/, '')
                    .replace(/\*\*/g, '')
                    .replace(/`/g, '')
                    .replace(/[_#>]+/g, '')
                    .replace(/[★☆◆■●♦•◦→←↑↓↔✓✔✗❌🚀💡🔥]/g, '')
                    .replace(/[^\w\s.,;:!?%()\-]/g, '')
                  )
                  .filter(p => {
                    const trimmed = p.trim().toLowerCase();
                    return (
                      p.length > 2 &&
                      !/^of course[.!]?$/i.test(p) &&
                      !/^as an? (ai|assistant|expert|model)/i.test(p) &&
                      !/^here is a summary/i.test(p) &&
                      !/^the analysis is based/i.test(p) &&
                      !/^in summary|^in conclusion|^conclusion|^overall|^key points|^insights?:?$/i.test(trimmed) &&
                      trimmed !== 'executive summary' &&
                      !/^executive summary|^key performance|^metric|^advanced trends|^strategic recommendation|^summary|^recommendation|^insight|^total|^verified|^ad |^campaign |^customer |^negative |^the data |^absence /.test(trimmed) &&
                      !/\|/.test(p) &&
                      p.length > 15
                    );
                  });
                return (
                  <ul style={{ margin: 0, paddingLeft: 24 }}>
                    {points.map((point, idx) => (
                      <li key={idx} style={{ marginBottom: 8 }}>{point}</li>
                    ))}
                  </ul>
                );
              })()}
            </div>
          </div>
        )}

        {/* Gemini Chat Box: only show after summarize */}
        {summary && preview && (
          <GeminiChatBox contextData={preview} persona={persona} />
        )}

        {/* Footer / Status */}
        <div style={{ borderTop: "1px solid #e0e0e0", marginTop: 0, paddingTop: 20, paddingLeft: 40, paddingRight: 40, paddingBottom: 20 }}>
        </div>

      </div>
    </div>
  );
}

// Helper component for pretty table preview (CSV robust)
function CsvTablePreview({ csv }) {
  if (!csv) return null;
  const preferredOrder = [
    'account_id', 'date', 'campaign_id', 'campaign_name', 'impressions', 'clicks', 'cost',
    'Conversion', 'Conversion Value', 'Search Impression Share', 'All Conversion', 'All Conversion Value', 'Revenue', 'Average Order Value', 'Lead Revenue',
    'all_conversions', 'ad_group_id', 'ad_group_name', 'ad_id', 'ad_name', 'keyword', 'search_term', 'landing_page', 'negative_keyword'
  ];
  const lines = csv.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return <pre>{csv}</pre>;
  let headers = lines[0].split(",").map(h => h.trim());
  headers = headers.filter(h => h && h.toLowerCase() !== 'unknown' && !h.startsWith('Unnamed:'));
  headers = [
    ...preferredOrder.filter(h => headers.includes(h)),
    ...headers.filter(h => !preferredOrder.includes(h))
  ];
  // Parse rows as objects: {header: value}
  const rows = lines.slice(1).map(line => {
    const cells = line.split(",");
    const obj = {};
    headers.forEach((h) => {
      // Find the index of this header in the original header row
      const origIdx = lines[0].split(",").map(hh => hh.trim()).indexOf(h);
      obj[h] = origIdx >= 0 ? (cells[origIdx] ?? "") : "";
    });
    return obj;
  });
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th key={i} style={{ border: '1px solid #e0e0e0', background: '#f8f9fa', color: '#1a237e', padding: '10px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, 100).map((row, i) => (
          <tr key={i} style={{ background: i % 2 === 0 ? '#fff' : '#f8f9fc' }}>
            {headers.map((h, j) => (
              <td key={j} style={{ border: '1px solid #e0e0e0', color: '#333', padding: '10px 12px', whiteSpace: 'nowrap' }}>{
                !isNaN(row[h]) && row[h] !== '' && row[h] !== null ? Math.round(Number(row[h])) : row[h]
              }</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
