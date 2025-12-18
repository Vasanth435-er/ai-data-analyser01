import React, { useContext, useState, useRef } from "react";
import ReactMarkdown from 'react-markdown';
import { Card, Button, Text } from "@dentsu-ui/components";
import { SelectionContext } from "../SelectionContext";
import GeminiChatBox from "../components/GeminiChatBox";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

export default function UploadPage({ multiSources = [], setPreviewData }) {
  const { selectionType } = useContext(SelectionContext);

  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState("");
  const [geminiSummary, setGeminiSummary] = useState("");
  const [preview, setPreview] = useState("");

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
          const lines = j.preview_text.split(/\r?\n/).filter(Boolean);
          if (lines.length > 1) {
            const headers = lines[0].split(/\s{2,}|\t/).map(h => h.trim());
            const rows = lines.slice(1).map(line => {
              const cells = line.split(/\s{2,}|\t/).map(cell => cell.trim());
              const obj = {};
              headers.forEach((h, i) => obj[h] = cells[i]);
              return obj;
            });
            setPreviewData({ columns: headers, rows });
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
    }
  };

  // Summarize after preview
  const handleSummarize = async () => {
    if (!files || files.length === 0) return;
    setLoading(true);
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
      } else {
        setSummary(j.summary || "(no summary)");
        setGeminiSummary(j.gemini_summary || "");
      }
    } catch (err) {
      console.error(err);
      setSummary("Summarize failed — backend not reachable");
    } finally {
      setLoading(false);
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
              disabled={!files || loading}
              onClick={handleFetchPreview}
            >
              {loading ? "Loading..." : "Fetch"}
            </Button>
            <Button
              style={{
                backgroundColor: "#000",
                color: "#fff",
                minWidth: 120,
                padding: "10px 14px",
                fontWeight: 700,
              }}
              disabled={!files || loading || !preview}
              onClick={handleSummarize}
            >
              {loading ? "Loading..." : "Summarize"}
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
            }}>
              <Text small style={{ fontWeight: 700, fontSize: 20, marginBottom: 18 }}>
                Preview (First Rows)
              </Text>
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
              <div style={{ fontSize: 18, color: '#222' }}>{summary}</div>
            </div>
          )}
          {geminiSummary && (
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
              <Text small style={{ fontWeight: 700, fontSize: 20, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                Gemini AI Insights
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
                  position: 'relative'
                }}
              >
                {/* Advanced, clean, point-wise Gemini summary */}
                {(() => {
                  let points = geminiSummary
                    .split(/\s*-\s+|\n|(?<=\.)\s+/)
                    .map(p => p.trim())
                    .filter((p, i, arr) => p.length > 0 && arr.indexOf(p) === i);
                  points = points.map(p => p.replace(/^[-•\d.\s]+/, ''));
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
          {geminiSummary && (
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
            }}>
              <GeminiChatBox contextData={geminiSummary} />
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
  const lines = preview.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return <pre>{preview}</pre>;
  const headers = lines[0].split(/\s{2,}|\t/).map(h => h.trim());
  const rows = lines.slice(1).map(line => line.split(/\s{2,}|\t/).map(cell => cell.trim()));
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} style={{ background: '#fff' }}>
            {row.map((cell, j) => (
              <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px' }}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
