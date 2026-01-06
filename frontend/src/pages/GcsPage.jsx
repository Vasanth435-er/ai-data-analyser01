// src/pages/GcsPage.jsx
// -----------------------------------------------------------------------------
// Dentsu AI DataAnalyser - Google Cloud Storage Page (Native HTML, Compact UI)
// Features:
// - OAuth popup and auth status
// - List GCS buckets and files via backend routes
// - Preview first bytes of a file, basic text summary, and Gemini insights
// - Small, neat styling without any external component library
// - Persona selector and robust UX (loading, errors, refresh)
// -----------------------------------------------------------------------------

import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { SelectionContext } from "../SelectionContext";
import GeminiChatBox from "../components/GeminiChatBox";
import ReactMarkdown from 'react-markdown';

// Prefer Vite env, fallback to CRA, and finally localhost. Append "/api".
const API_BASE =
  (import.meta?.env?.VITE_API_BASE || process.env.REACT_APP_BACKEND || "http://localhost:5000") + "/api";

// Optional personas to tailor Gemini tone
const PERSONAS = [
  "General",
  "Business Analyst",
  "Executive",
  "Marketing Manager",
  "Data Scientist",
];

export default function GcsPage({ setPreviewData }) {
  const { selectionType, persona } = useContext(SelectionContext);

  // Auth
  const [signedIn, setSignedIn] = useState(false);
  const [userInfo, setUserInfo] = useState(null);

  // Buckets/files
  const [buckets, setBuckets] = useState([]);      // string[]
  const [selectedBucket, setSelectedBucket] = useState("");
  const [files, setFiles] = useState([]);          // string[]
  const [selectedFile, setSelectedFile] = useState("");



  // Outputs
  const [preview, setPreview] = useState("");
  const [summary, setSummary] = useState("");
  const [geminiSummary, setGeminiSummary] = useState("");
  const [verifiedMetrics, setVerifiedMetrics] = useState(null);
  const [dateRange, setDateRange] = useState(null);

  // Status flags
  const [loadingBuckets, setLoadingBuckets] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [activeButton, setActiveButton] = useState(null); // 'preview' | 'summarize' | null

  // Feedback
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Focus refs
  const bucketRef = useRef(null);
  const fileRef = useRef(null);

  // Derived booleans
  const hasBuckets = useMemo(() => buckets && buckets.length > 0, [buckets]);
  const hasFiles = useMemo(() => files && files.length > 0, [files]);
  const canAnalyze = useMemo(() => signedIn && !!selectedBucket && !!selectedFile, [signedIn, selectedBucket, selectedFile]);

  // -----------------------------------------------------------------------------
  // Lifecycle: authenticate and listen to popup messages
  // -----------------------------------------------------------------------------
  useEffect(() => {
    checkAuthStatus();

    const handlePopupMessage = (ev) => {
      if (ev?.data?.type === "oauth_success") {
        setTimeout(() => {
          checkAuthStatus();
        }, 800);
      }
    };
    window.addEventListener("message", handlePopupMessage);

    // Optional: detect ?oauth_success=1
    const params = new URLSearchParams(window.location.search);
    if (params.get("oauth_success") === "1") {
      setTimeout(() => {
        checkAuthStatus();
        params.delete("oauth_success");
        window.history.replaceState({}, "", window.location.pathname);
      }, 800);
    }

    return () => window.removeEventListener("message", handlePopupMessage);
  }, []);

  // -----------------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------------
  function clearAll() {
    setBuckets([]);
    setSelectedBucket("");
    setFiles([]);
    setSelectedFile("");
    setPreview("");
    setSummary("");
    setGeminiSummary("");
    setStatusMsg("");
    setErrorMsg("");
  }

  function setTransientStatus(msg, ms = 2000) {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), ms);
  }

  function setTransientError(msg, ms = 3000) {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(""), ms);
  }

  function openOAuthPopup() {
    const width = 600;
    const height = 700;
    const left = window.screenX + (window.innerWidth - width) / 2;
    const top = window.screenY + (window.innerHeight - height) / 2;

    const popup = window.open(
      `${API_BASE}/auth/google`,
      "gcs_oauth",
      `width=${width},height=${height},left=${left},top=${top}`
    );

    const timer = setInterval(() => {
      if (!popup || popup.closed) {
        clearInterval(timer);
        setTimeout(() => {
          checkAuthStatus();
        }, 800);
      }
    }, 500);
  }

  // -----------------------------------------------------------------------------
  // Auth
  // -----------------------------------------------------------------------------
  async function checkAuthStatus() {
    try {
      const res = await fetch(`${API_BASE}/auth/status`, { credentials: "include" });
      const j = await res.json();
      setSignedIn(j.signed_in === true);
      setUserInfo(j.user || null);
      if (j.signed_in) {
        await refreshBuckets();
      } else {
        clearAll();
      }
    } catch (err) {
      console.error("Auth status error:", err);
      clearAll();
      setTransientError("Unable to verify sign-in");
    }
  }

  async function handleSignOut() {
    try {
      const res = await fetch(`${API_BASE}/auth/signout`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error(res.statusText);
      clearAll();
      setSignedIn(false);
      setUserInfo(null);
      setTransientStatus("Signed out");
    } catch (err) {
      console.error("Sign out error:", err);
      setTransientError("Sign out failed");
    }
  }

  // -----------------------------------------------------------------------------
  // Buckets & Files
  // -----------------------------------------------------------------------------
  async function refreshBuckets() {
    setLoadingBuckets(true);
    try {
      const res = await fetch(`${API_BASE}/gcs/buckets`, { credentials: "include" });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || res.statusText || "Buckets request failed");

      const names = Array.isArray(j.buckets) ? j.buckets.map(b => b.name) : [];
      setBuckets(names);
      if (names.length) {
        // Preserve selected bucket if still present
        setSelectedBucket(prev => names.includes(prev) ? prev : "");
        setFiles([]);
        setSelectedFile("");
        setTransientStatus("Select a bucket");
      } else {
        setSelectedBucket("");
        setFiles([]);
        setSelectedFile("");
        setTransientStatus("No buckets found");
      }
    } catch (err) {
      console.error("Buckets error:", err);
      setBuckets([]);
      setSelectedBucket("");
      setFiles([]);
      setSelectedFile("");
      setTransientError("Failed to load buckets");
    } finally {
      setLoadingBuckets(false);
    }
  }

  async function refreshFiles(bucketName) {
    setLoadingFiles(true);
    try {
      const res = await fetch(`${API_BASE}/gcs/files?bucket=${encodeURIComponent(bucketName)}`, {
        credentials: "include",
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || res.statusText || "Files request failed");

      const fileObjs = Array.isArray(j.files) ? j.files : [];
      setFiles(fileObjs);
      if (fileObjs.length) {
        // Preserve selected file if still present
        setSelectedFile(prev => fileObjs.some(f => f.name === prev) ? prev : "");
        setTransientStatus("Select a file");
      } else {
        setSelectedFile("");
        setTransientStatus("No files in bucket");
      }
    } catch (err) {
      console.error("Files error:", err);
      setFiles([]);
      setSelectedFile("");
      setTransientError("Failed to load files");
    } finally {
      setLoadingFiles(false);
    }
  }

  // -----------------------------------------------------------------------------
  // Analyze (preview + summary + Gemini)
  // -----------------------------------------------------------------------------
  // Fetch preview only
  async function fetchPreview() {
    if (!selectedBucket || !selectedFile) {
      setTransientStatus("Select bucket and file");
      return;
    }
    setAnalyzing(true);
    setActiveButton('preview');
    setPreview("");
    setSummary("");
    setGeminiSummary("");
    try {
      const res = await fetch(`${API_BASE}/gcs/fetch_and_summary`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bucket: selectedBucket, filename: selectedFile, persona, full: true }),
      });
      const j = await res.json();
      if (!res.ok) {
        const errText = j?.error || res.statusText || "Analyze request failed";
        setTransientError(errText);
        if (setPreviewData) setPreviewData(null);
        return;
      }
      setPreview(j.preview_text || "");
      setVerifiedMetrics(j.verified_metrics || null);
      setDateRange(j.date_range || null);
      if (setPreviewData && j.preview_text) {
        // Parse CSV preview robustly and use preferred column order
        const preferredOrder = [
          'account_id', 'date', 'campaign_id', 'campaign_name', 'impressions', 'clicks', 'cost',
          'Conversion', 'Conversion Value', 'Search Impression Share', 'All Conversion', 'All Conversion Value', 'Revenue', 'Average Order Value', 'Lead Revenue',
          'all_conversions', 'ad_group_id', 'ad_group_name', 'ad_id', 'ad_name', 'keyword', 'search_term', 'landing_page', 'negative_keyword'
        ];
        const lines = j.preview_text.split(/\r?\n/).filter(Boolean);
        if (lines.length > 1) {
          let headers = lines[0].split(",").map(h => h.trim());
          // Reorder headers to preferred order if possible
          headers = [
            ...preferredOrder.filter(h => headers.includes(h)),
            ...headers.filter(h => !preferredOrder.includes(h))
          ];
          const rows = lines.slice(1).map(line => {
            const cells = line.split(",").map(cell => cell.trim());
            const obj = {};
            headers.forEach((h, i) => obj[h] = cells[i]);
            return obj;
          });
          setPreviewData({ columns: headers, rows });
        } else {
          setPreviewData(null);
        }
      }
    } catch (err) {
      console.error("Analyze error:", err);
      setPreview("");
      if (setPreviewData) setPreviewData(null);
    } finally {
      setAnalyzing(false);
      setActiveButton(null);
    }
  }

  // Fetch summary only
  async function fetchSummary() {
    if (!selectedBucket || !selectedFile) {
      setTransientStatus("Select bucket and file");
      return;
    }
    setAnalyzing(true);
    setActiveButton('summarize');
    setSummary("");
    setGeminiSummary("");
    try {
      const res = await fetch(`${API_BASE}/gcs/fetch_and_summary`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bucket: selectedBucket, filename: selectedFile, persona }),
      });
      const j = await res.json();
      if (!res.ok) {
        const errText = j?.error || res.statusText || "Analyze request failed";
        setTransientError(errText);
        return;
      }
      setSummary(j.summary || "(no summary)");
      setGeminiSummary(j.gemini_summary || "");
      setVerifiedMetrics(j.verified_metrics || null);
      setDateRange(j.date_range || null);
      if (!j.gemini_summary && j.warning) setTransientStatus(j.warning);
    } catch (err) {
      console.error("Summary error:", err);
      setSummary("Fetch failed — backend not reachable");
      setGeminiSummary("");
      setVerifiedMetrics(null);
      setDateRange(null);
    } finally {
      setAnalyzing(false);
      setActiveButton(null);
    }
  }

  // -----------------------------------------------------------------------------
  // Styles (compact, neutral)
  // -----------------------------------------------------------------------------
  const pageStyle = {
    padding: 16,
    display: "flex",
    justifyContent: "center",
  };

  const cardStyle = {
    width: "100%",
    maxWidth: 960,
    border: "1px solid #ddd",
    borderRadius: 8,
    padding: 20,
    fontFamily: "Inter, Arial, sans-serif",
    fontSize: 13,
    background: "#fff",
    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
  };

  const headerRow = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  };

  const button = {
    fontSize: 12,
    padding: "6px 12px",
    borderRadius: 4,
    border: "1px solid #000",
    backgroundColor: "#000",
    color: "#fff",
    cursor: "pointer",
  };

  const secondaryButton = {
    ...button,
    backgroundColor: "#000",
    color: "#fff",
    border: "1px solid #000",
  };

  const dangerButton = {
    ...button,
    backgroundColor: "#fff",
    color: "#000",
    border: "1px solid #000",
  };

  const smallText = { fontSize: 12, color: "#666" };

  const controlRow = {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    alignItems: "flex-end",
    paddingBottom: 12,
    borderBottom: "1px solid #eee",
    marginBottom: 12,
  };

  const fieldCol = { display: "flex", flexDirection: "column", gap: 6 };

  const label = { fontSize: 12, fontWeight: 600 };

  const select = {
    fontSize: 12,
    height: 28,
    padding: "2px 6px",
    borderRadius: 4,
    border: "1px solid #ccc",
    minWidth: 160,
    background: "#fff",
  };

  const divider = { borderTop: "1px solid #eee", marginTop: 12, paddingTop: 8 };

  const blockTitle = { fontSize: 12, fontWeight: 600 };

  const preBlock = {
    whiteSpace: "pre-wrap",
    maxHeight: 300,
    overflow: "auto",
    background: "#fafafa",
    border: "1px solid #eee",
    borderRadius: 6,
    padding: 10,
  };

  const textBlock = {
    background: "#fff",
    border: "1px solid #eee",
    borderRadius: 6,
    padding: 10,
  };

  const geminiBlock = {
    background: "#f0f7ff",
    border: "1px solid #b3d1ff",
    borderRadius: 6,
    padding: 10,
    fontStyle: "italic",
  };

  // -----------------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------------
  return (
    <div style={pageStyle}>
      
      <div style={cardStyle}>
        <div style={headerRow}>
          <h2 style={{ margin: 0 }}>Google Cloud Storage</h2>
          <div style={{ display: "flex", gap: 8 }}>
            {signedIn ? (
              <button style={button} onClick={handleSignOut}>Sign Out</button>
            ) : (
              <button style={button} onClick={openOAuthPopup}>Sign In</button>
            )}
          </div>
        </div>

        <div style={{ marginBottom: 8 }}>
          <span style={smallText}>
            Mode: {selectionType === "single" ? "Single Data Source" : "Multiple Data Sources"}
          </span>
        </div>

        <div style={{ marginBottom: 8 }}>
          <span style={smallText}>
            Signed in: {signedIn ? "Yes" : "No"} • {userInfo ? (userInfo.name || userInfo.email) : "No account info"}
          </span>
        </div>



        {/* Controls */}
        <div style={controlRow}>
          {/* Bucket */}
          <div style={fieldCol}>
            <span style={label}>Bucket</span>
            <select
              ref={bucketRef}
              value={selectedBucket}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedBucket(val);
                if (val) {
                  refreshFiles(val);
                } else {
                  setFiles([]);
                  setSelectedFile("");
                }
              }}
              style={select}
            >
              <option value="">{loadingBuckets ? "Loading..." : "Select bucket"}</option>
              {buckets.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={button} onClick={refreshBuckets} disabled={!signedIn || loadingBuckets}>
                {loadingBuckets ? "Loading..." : "Refresh"}
              </button>
              <button
                style={dangerButton}
                onClick={() => {
                  setBuckets([]);
                  setSelectedBucket("");
                  setFiles([]);
                  setSelectedFile("");
                  setPreview("");
                  setSummary("");
                  setGeminiSummary("");
                  setTransientStatus("Cleared bucket selection");
                }}
              >
                Clear
              </button>
            </div>
          </div>

          {/* File */}
          <div style={fieldCol}>
            <span style={label}>File</span>
            <select
              ref={fileRef}
              value={selectedFile}
              onChange={(e) => setSelectedFile(e.target.value)}
              style={select}
            >
              <option value="">{loadingFiles ? "Loading..." : "Select file"}</option>
              {files.map((f) => (
                <option key={f.name} value={f.name}>{f.name}</option>
              ))}
            </select>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                style={button}
                onClick={() => selectedBucket && refreshFiles(selectedBucket)}
                disabled={!selectedBucket || loadingFiles}
              >
                {loadingFiles ? "Loading..." : "Refresh"}
              </button>
              <button
                style={dangerButton}
                onClick={() => {
                  setFiles([]);
                  setSelectedFile("");
                  setPreview("");
                  setSummary("");
                  setGeminiSummary("");
                  setTransientStatus("Cleared file selection");
                }}
              >
                Clear
              </button>
            </div>
          </div>

          {/* Actions */}
          <div style={fieldCol}>
            <span style={label}>Actions</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                style={secondaryButton}
                onClick={fetchPreview}
                disabled={!canAnalyze || (analyzing && activeButton === 'preview')}
              >
                {(analyzing && activeButton === 'preview') ? "Processing..." : "Fetch Preview"}
              </button>
              <button
                style={button}
                onClick={fetchSummary}
                disabled={!canAnalyze || (analyzing && activeButton === 'summarize')}
              >
                {(analyzing && activeButton === 'summarize') ? "Processing..." : "Summarize"}
              </button>
              <button
                style={button}
                onClick={() => {
                  setPreview("");
                  setSummary("");
                  setGeminiSummary("");
                }}
                disabled={analyzing}
              >
                Reset Output
              </button>
            </div>
          </div>
        </div>

        {/* Empty states */}
        {!signedIn && (
          <div style={{ marginTop: 8 }}>
            <span style={smallText}>Please sign in to list buckets and files.</span>
          </div>
        )}

        {signedIn && !hasBuckets && !loadingBuckets && (
          <div style={{ marginTop: 8 }}>
            <span style={smallText}>No buckets found or access denied. Ensure credentials are set and try Refresh.</span>
          </div>
        )}

        {signedIn && selectedBucket && !hasFiles && !loadingFiles && (
          <div style={{ marginTop: 8 }}>
            <span style={smallText}>No files found in bucket. Try a different bucket or upload files.</span>
          </div>
        )}

        {/* Preview */}
        {preview && (
          <div style={{ marginTop: 12, width: '100%', maxWidth: 1100, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 24, border: '1px solid #eee', position: 'relative' }}>
            <div style={{ fontWeight: 700, fontSize: 20, marginBottom: 18 }}>
              Preview (full data)
            </div>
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
            <div style={{ overflowY: 'auto', overflowX: 'auto', width: '100%', maxHeight: 400, borderRadius: 8 }}>
              <div style={{ minWidth: 900 }}>
                <CsvTablePreview csv={preview} />
              </div>
            </div>
          </div>
        )}

        {/* Summary */}
        {summary && (
          <div style={{ marginTop: 12, width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 32, border: '1px solid #eee' }}>
            <div style={{ fontWeight: 700, fontSize: 24, marginBottom: 18 }}>Summary</div>
            {/* Date Range and Metrics Section */}
            <div style={{ marginTop: 8, marginBottom: 18, fontSize: 16, color: '#222', background: '#f8f8f8', borderRadius: 8, padding: 18, border: '1px solid #eee' }}>
              {dateRange && dateRange.start && dateRange.end && (
                <div style={{ marginBottom: 8 }}>
                  <strong>Date Range:</strong> {dateRange.start} to {dateRange.end}
                </div>
              )}
              {verifiedMetrics && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
                  {Object.entries(verifiedMetrics).map(([k, v]) => (
                    <div key={k} style={{ minWidth: 160, marginBottom: 6 }}>
                      <span style={{ color: '#666', fontSize: 14 }}>{k.replace(/_/g, ' ').replace('total ', 'Total ').replace('avg ', 'Avg. ')}</span><br />
                      <span style={{ fontWeight: 700, fontSize: 17 }}>{v !== null && v !== undefined ? v : '-'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ fontSize: 18, color: '#222' }}>{summary}</div>
          </div>
        )}

        {/* Gemini */}
        {geminiSummary && (
          <div style={{ marginTop: 12, position: 'relative', width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 24, border: '1px solid #eee' }}>
            <div style={{ color: '#111', position: 'relative', minHeight: 36, fontWeight: 700, fontSize: 20, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              Gemini AI Insights
              <button
                title="Copy summary"
                onClick={() => navigator.clipboard.writeText(geminiSummary)}
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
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
            </div>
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
                  .replace(/[*#`>]+/g, '')
                  .split(/\n|(?<=\.)\s+/)
                  .map(p => p.trim().replace(/^[-–—]\s*/, '')) // Remove leading hyphens/dashes
                  .filter(p => p.length > 2 && !/^of course$/i.test(p) && !/^here is a summary/i.test(p) && !/^the analysis is based/i.test(p));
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
        {summary && (
          <GeminiChatBox contextData={summary} persona={persona} />
        )}

        {/* Footer / Status */}
        <div style={divider}>
          {!!statusMsg && <span style={{ fontSize: 12, color: "#444" }}>{statusMsg}</span>}
          {!!errorMsg && <span style={{ fontSize: 12, color: "#d32f2f", marginLeft: 10 }}>{errorMsg}</span>}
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
            <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} style={{ background: '#fff' }}>
            {headers.map((h, j) => (
              <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px', whiteSpace: 'nowrap' }}>{row[h]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
