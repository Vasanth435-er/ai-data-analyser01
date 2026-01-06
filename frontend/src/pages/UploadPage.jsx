import React, { useContext, useState, useRef, useEffect } from "react";
import Papa from 'papaparse';
import ReactMarkdown from 'react-markdown';
import { Card, Button, Text } from "@dentsu-ui/components";
import { SelectionContext } from "../SelectionContext";
import GeminiChatBox from "../components/GeminiChatBox";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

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
    <div className="content" style={{ minHeight: '100vh', display: 'block', margin: 0, padding: 0 }}>
      <Card style={{
        padding: 24,
        width: '100%',
        margin: 0,
        boxSizing: 'border-box',
        borderRadius: 0,
        background: '#fff',
        boxShadow: 'none',
        border: 'none',
      }}>
        <h2 style={{ fontWeight: 700, color: '#111', marginBottom: 18 }}>Upload CSV / Excel for AI Insights</h2>

        <Text style={{ fontWeight: "bold", marginBottom: 12 }}>
          {selectionType === "single"
            ? "Single Data Source Mode"
            : "Multiple Data Sources Mode"}
        </Text>

        {/* Show selected sources in multi-source mode */}
        {selectionType === "multiple" && multiSources && multiSources.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <Text small style={{ color: '#444', fontWeight: 600 }}>
              Selected Sources: {multiSources.map(s => {
                if (s === 'upload') return 'Upload CSV/Excel';
                if (s === 'googleads') return 'Google Ads API';
                if (s === 'gcs') return 'From Google Cloud';
                return s;
              }).join(', ')}
            </Text>
          </div>
        )}

        <input
          id="file-input"
          ref={inputRef}
          type="file"
          accept="
    .csv,
    text/csv,
    .xls,
    application/vnd.ms-excel,
    .xlsx,
    application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
  "
          multiple={selectionType === "multiple"}
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Choose File Button */}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Button
              onClick={() => inputRef.current && inputRef.current.click()}
              style={{
                backgroundColor: "#000",
                color: "#fff",
                padding: "8px 14px",
                fontWeight: 700,
              }}
            >
              Choose File
            </Button>

            <div style={{ flex: 1, minWidth: 0 }}>
              {files && files.length > 0 ? (
                <div
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: 14,
                  }}
                >
                  {files.length === 1
                    ? files[0].name
                    : `${files.length} files selected`}
                </div>
              ) : (
                <div style={{ color: "#666" }}>
                  No file selected — pick a CSV or XLSX
                </div>
              )}
            </div>
          </div>

          {/* Buttons: Fetch and Summarize */}
          <div style={{ display: "flex", gap: 8 }}>
            <Button
              style={{
                backgroundColor: "#000",
                color: "#fff",
                minWidth: 120,
                padding: "10px 14px",
                fontWeight: 700,
              }}
              disabled={!files || (loading && activeButton === 'fetch')}
              onClick={handleFetchPreview}
            >
              {loading && activeButton === 'fetch' ? "Loading..." : "Fetch"}
            </Button>
            <Button
              style={{
                backgroundColor: "#000",
                color: "#fff",
                minWidth: 120,
                padding: "10px 14px",
                fontWeight: 700,
              }}
              disabled={!files || (loading && activeButton === 'summarize') || !preview}
              onClick={handleSummarize}
            >
              {loading && activeButton === 'summarize' ? "Loading..." : "Summarize"}
            </Button>
            <Button onClick={resetAll}>Reset</Button>
          </div>

          {/* Preview */}
          {preview && (
            <div style={{
              marginTop: 12,
              width: '100%',
              marginLeft: 0,
              marginRight: 0,
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 2px 16px rgba(0,0,0,0.08)',
              padding: 24,
              border: '1px solid #eee',
              position: 'relative',
            }}>
              <Text small style={{ fontWeight: 700, fontSize: 20, marginBottom: 18 }}>
                Preview (First Rows)
              </Text>
              <button
                title="Download preview table"
                style={{ position: 'absolute', top: 24, right: 24, background: '#fff', border: '1px solid #222', borderRadius: '50%', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(44,44,44,0.08)', cursor: 'pointer', transition: 'background 0.2s, box-shadow 0.2s' }}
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
                onMouseOver={e => e.currentTarget.style.background = '#eee'}
                onMouseOut={e => e.currentTarget.style.background = '#fff'}
              >
                <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path d="M12 4v12m0 0l-4-4m4 4l4-4" stroke="#222" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="4" y="18" width="16" height="2" rx="1" fill="#222"/></svg>
              </button>
              <div style={{
                overflowX: 'auto',
                overflowY: 'auto',
                width: '100%',
                maxHeight: 400,
                border: '1px solid #eee',
                borderRadius: 8,
                background: '#fff',
              }}>
                <div style={{ minWidth: 900 }}>
                  <TablePreview preview={preview} />
                </div>
              </div>
            </div>
          )}

          {/* Summary and Gemini AI Insights, then chat box */}
          {summary && (
            <div style={{ marginTop: 12, width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 32, border: '1px solid #eee' }}>
              <Text small style={{ fontWeight: 700, fontSize: 24, marginBottom: 18 }}>
                Summary
              </Text>
              <div style={{ fontSize: 18, color: '#222', marginBottom: 12 }}>{summary}</div>
              {verifiedMetrics && (
                <div style={{ fontSize: 16, color: '#333', background: '#f8f8f8', border: '1px solid #eee', borderRadius: 8, padding: 16, marginTop: 8 }}>
                  <b>Verified Metrics (calculated):</b>
                  <ul style={{ margin: 0, paddingLeft: 24 }}>
                    {Object.entries(verifiedMetrics).map(([k, v]) => (
                      <li key={k}><b>{k.replace(/_/g, ' ')}:</b> {v}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {(geminiSummary || (loading && activeButton === 'summarize')) && (
            <div style={{
              marginTop: 12,
              width: '100%',
              marginLeft: 0,
              marginRight: 0,
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 2px 16px rgba(0,0,0,0.08)',
              padding: 24,
              border: '1px solid #eee',
              position: 'relative',
              minHeight: 120
            }}>
              <Text small style={{ fontWeight: 700, fontSize: 20, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                Gemini AI Insights
                {geminiSummary && (
                  <button
                    title="Copy summary"
                    onClick={() => navigator.clipboard.writeText(geminiSummary)}
                    style={{
                      position: 'absolute',
                      top: 18,
                      right: 24,
                      background: '#fff',
                      border: '1px solid #222',
                      borderRadius: '50%',
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 2px 8px rgba(44,44,44,0.08)',
                      cursor: 'pointer',
                      transition: 'background 0.2s, box-shadow 0.2s',
                    }}
                    onMouseOver={e => e.currentTarget.style.background = '#eee'}
                    onMouseOut={e => e.currentTarget.style.background = '#fff'}
                  >
                    <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="9" y="9" width="7" height="10" rx="2" stroke="#222" strokeWidth="1.5"/><rect x="5" y="5" width="7" height="10" rx="2" fill="#fff" stroke="#222" strokeWidth="1.5"/></svg>
                  </button>
                )}
              </Text>
              <div
                style={{
                  background: "#fff",
                  padding: 12,
                  border: "1px solid #222",
                  color: "#111",
                  fontStyle: 'normal',
                  borderRadius: 6,
                  fontSize: 17,
                  marginTop: 8,
                  position: 'relative',
                  minHeight: 60
                }}
              >
                {loading && activeButton === 'summarize' && !geminiSummary ? (
                  <div style={{ color: '#888', fontSize: 16, textAlign: 'center', padding: 24 }}>
                    <span className="spinner" style={{ marginRight: 8, verticalAlign: 'middle' }}>⏳</span>
                    Generating Gemini summary...
                  </div>
                ) : (() => {
                  // Remove markdown, bullets, and filter out non-informative lines
                  let points = geminiSummary
                    .replace(/[*#`>]+/g, '') // Remove markdown symbols
                    .split(/\n|(?<=\.)\s+/)
                    .map(p => p.trim())
                    .filter(p =>
                      p.length > 2 &&
                      !/^of course[.!]?$/i.test(p) &&
                      !/^as an? (ai|assistant|expert|model)/i.test(p) &&
                      !/^here is a summary/i.test(p) &&
                      !/^the analysis is based/i.test(p) &&
                      !/^executive summary$/i.test(p)
                    );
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
          {/* Chat box only after summary and Gemini summary */}
          {(geminiSummary || (loading && activeButton === 'summarize')) && (
            <div style={{
              marginTop: 32,
              width: '100%',
              marginLeft: 0,
              marginRight: 0,
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 2px 16px rgba(0,0,0,0.08)',
              padding: 24,
              border: '1px solid #eee',
              minHeight: 120
            }}>
              {loading && activeButton === 'summarize' && !geminiSummary ? (
                <div style={{ color: '#888', fontSize: 16, textAlign: 'center', padding: 24 }}>
                  <span className="spinner" style={{ marginRight: 8, verticalAlign: 'middle' }}>⏳</span>
                  Loading Gemini chat...
                </div>
              ) : (
                <GeminiChatBox 
                  contextData={geminiSummary}
                  fullCsv={fullCsv}
                  rowCount={rowCount}
                  colCount={colCount}
                  persona={persona}
                />
              )}
            </div>
          )}
        </div>
        {/* Gemini Chat Box now shown only after summary and Gemini summary */}
      </Card>
    </div>
  );
}

// Helper component for pretty table preview
function TablePreview({ preview }) {
  if (!preview) return null;
  // Try CSV parse first
  let parsed = Papa.parse(preview, { header: false, skipEmptyLines: true });
  let rows = parsed.data;
  // If only one column, try splitting by whitespace (space-separated)
  if (rows.length > 0 && rows[0].length === 1) {
    rows = preview.split(/\r?\n/).filter(Boolean).map(line => line.trim().split(/\s{2,}|\t|,/));
  }
  if (!rows || rows.length === 0) return <pre>{preview}</pre>;
  const headers = rows[0];
  const dataRows = rows.slice(1);
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {dataRows.map((row, i) => (
          <tr key={i} style={{ background: '#fff' }}>
            {headers.map((_, j) => (
              <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px', whiteSpace: 'nowrap' }}>{row[j]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
