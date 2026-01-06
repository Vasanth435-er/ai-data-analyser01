// frontend/src/pages/GoogleAdsPage.jsx

import React, { useState, useContext, useEffect, useRef } from "react";
import { SelectionContext } from "../SelectionContext";
import { doFetch } from "../api";
import GeminiChatBox from "../components/GeminiChatBox";
import ReactMarkdown from 'react-markdown';

// Helper table component for displaying Google Ads data
function GoogleAdsTable({ data = [], preferredOrder = [] }) {
  let headers = [];
  let rows = data;
  if (data.columns && Array.isArray(data.columns)) {
    headers = data.columns;
    rows = data.rows || [];
  } else {
    // Collect all unique keys from all rows
    const headerSet = new Set();
    data.forEach(row => {
      Object.keys(row || {}).forEach(k => headerSet.add(k));
    });
    headers = Array.from(headerSet);
  }
  // Reorder headers to preferred order if possible
  const orderedHeaders = [
    ...preferredOrder.filter(h => headers.includes(h)),
    ...headers.filter(h => !preferredOrder.includes(h))
  ];
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
      <thead>
        <tr>
          {orderedHeaders.map((h, i) => (
            <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} style={{ background: '#fff' }}>
            {orderedHeaders.map((h, j) => (
              <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px', whiteSpace: 'nowrap' }}>{row[h]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function GoogleAdsPage({ setPreviewData, multiSources }) {
  // For custom ad account dropdown
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  // Ref for dropdown
  const accountDropdownRef = useRef(null);
  useEffect(() => {
    if (!showAccountDropdown) return;
    function handleClickOutside(e) {
      if (accountDropdownRef.current && !accountDropdownRef.current.contains(e.target)) {
        setShowAccountDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showAccountDropdown]);
  const { selectionType, persona } = useContext(SelectionContext);

  const [signedIn, setSignedIn] = useState(false);
  const [userInfo, setUserInfo] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [mccs, setMccs] = useState([]);
  const [selectedMcc, setSelectedMcc] = useState("");
  const [childAccounts, setChildAccounts] = useState([]);
  const [selectedAccounts, setSelectedAccounts] = useState([]);
  const [reportType, setReportType] = useState("campaign");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState("");
  const [verifiedMetrics, setVerifiedMetrics] = useState(null);
  const [dateRange, setDateRange] = useState(null);
  const [loading, setLoading] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

  // Always check auth and load accounts on mount and when multiSources changes (for multi-source mode)
  useEffect(() => {
    checkAuthStatus();
    const handlePopupMessage = (ev) => {
      if (ev?.data?.type === "oauth_success") {
        setTimeout(() => {
          checkAuthStatus();
          loadAccounts();
        }, 800);
      }
    };
    window.addEventListener("message", handlePopupMessage);
    return () => window.removeEventListener("message", handlePopupMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiSources]);

  async function checkAuthStatus() {
    try {
      const j = await doFetch("/api/auth/status");
      setSignedIn(j.signed_in === true);
      setUserInfo(j.user || null);
      if (j.signed_in) loadAccounts();
    } catch {
      setSignedIn(false);
      setUserInfo(null);
    }
  }

  async function loadAccounts() {
    try {
      const j = await doFetch("/api/googleads/accounts");
      setAccounts(j.accounts || []);
      setMccs(j.mccs || []);
    } catch (err) {
      console.error("Failed to load accounts:", err);
    }
  }

  useEffect(() => {
    async function fetchChildAccounts() {
      setChildAccounts([]);
      setSelectedAccounts([]);
      if (!selectedMcc) return;
      try {
        const res = await doFetch(`/api/googleads/child_accounts?mcc_id=${selectedMcc}`);
        setChildAccounts(res.child_accounts || []);
      } catch {
        setChildAccounts([]);
      }
    }
    fetchChildAccounts();
  }, [selectedMcc]);

  async function handleSignOut() {
    await doFetch("/api/auth/signout", { method: "POST" });
    setSignedIn(false);
    setUserInfo(null);
    setAccounts([]);
    setMccs([]);
    setSelectedAccounts([]);
    setSelectedMcc("");
    setResults([]);
    setSummary("");
  }

  async function fetchReport() {
    setSummary("");
    if (!selectedAccounts.length || !startDate || !endDate) {
      alert("Select ad accounts & date range");
      return;
    }
    setLoading(true);
    try {
      const j = await doFetch("/api/googleads/fetch_report", {
        method: "POST",
        body: {
          customer_ids: selectedAccounts,
          report_type: reportType,
          start_date: startDate,
          end_date: endDate,
          mcc_id: selectedMcc,
        },
      });
      setResults(j && j.results ? j.results : []);
      if (setPreviewData) {
        if (j && j.results && j.results.length > 0) {
          const headers = Object.keys(j.results[0]);
          setPreviewData({ columns: headers, rows: j.results });
        } else {
          setPreviewData(null);
        }
      }
      if (!j || !j.results) {
        setSummary("No data returned from backend");
        return;
      }
    } catch (err) {
      setResults([]);
      setSummary("Error fetching report: " + (err.message || String(err)));
      if (setPreviewData) setPreviewData(null);
    } finally {
      setLoading(false);
    }
  }

  async function fetchSummary() {
    if (!results.length) {
      alert("No report data to summarize");
      return;
    }
    setSummarizing(true);
    try {
      const summaryRes = await doFetch("/api/googleads/ads_summary", {
        method: "POST",
        body: { ads_data: results, persona },
      });
      setSummary(summaryRes && summaryRes.summary ? summaryRes.summary : "Gemini summary unavailable");
      setVerifiedMetrics(summaryRes && summaryRes.verified_metrics ? summaryRes.verified_metrics : null);
      setDateRange(summaryRes && summaryRes.date_range ? summaryRes.date_range : null);
    } catch (err) {
      setSummary("Gemini summary unavailable (error: " + (err.details?.message || err.message || "unknown") + ")");
      setVerifiedMetrics(null);
      setDateRange(null);
      console.error("Gemini summary error:", err);
    } finally {
      setSummarizing(false);
    }
  }

  const compactInput = {
    fontSize: 13,
    borderRadius: 4,
    border: "1px solid #ccc",
    height: 28,
    padding: "2px 6px",
    maxWidth: 180,
  };

  const compactButton = {
    backgroundColor: "#000",
    color: "#fff",
    borderRadius: 4,
    border: "1px solid #000",
    padding: "4px 12px",
    fontSize: 13,
    fontWeight: 600,
    height: 28,
    cursor: "pointer",
  };

  const disabledButton = {
    ...compactButton,
    opacity: 0.6,
    cursor: "not-allowed",
  };

  return (
    <div style={{ padding: 24, border: "1px solid #ddd", borderRadius: 6 }}>
      
      <h2 style={{ fontWeight: 700, color: '#111', marginBottom: 18 }}>Connect to Google Ads</h2>



      {!signedIn ? (
        <button style={compactButton} onClick={() => window.open(`${import.meta.env.VITE_API_BASE}/api/auth/google`)}>
          Sign In With Google
        </button>
      ) : (
        <>
          <div style={{ fontSize: 13, marginBottom: 12 }}>
            Selected MCC Account:{" "}
            <strong>
              {mccs.find((m) => m.customer_id === selectedMcc)?.descriptive_name || "None"} {selectedMcc && `(${selectedMcc})`}
            </strong>
          </div>

          <div style={{ fontSize: 13, marginBottom: 8 }}>Select Ad Account and Report</div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 16 }}>
            <select value={selectedMcc} onChange={(e) => setSelectedMcc(e.target.value)} style={compactInput}>
              <option value="">MCC</option>
              {mccs.map((a) => (
                <option key={a.customer_id} value={a.customer_id}>
                  {a.descriptive_name} ({a.customer_id})
                </option>
              ))}
            </select>

            {/* Custom Ad Account Select Button */}
            <div style={{ position: 'relative', minWidth: 220 }}>
              <button
                style={{
                  backgroundColor: '#fff',
                  color: '#000',
                  borderRadius: 4,
                  border: '1px solid #ccc',
                  width: '100%',
                  textAlign: 'left',
                  height: 40,
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  padding: '4px 12px',
                }}
                onClick={() => setShowAccountDropdown((v) => !v)}
                type="button"
              >
                {selectedAccounts.length === 0
                  ? 'Select Ad Accounts'
                  : selectedAccounts.length === 1
                    ? '1 Ads Account Selected'
                    : `${selectedAccounts.length} Ads Accounts Selected`}
              </button>
              {showAccountDropdown && (
                <div
                  ref={accountDropdownRef}
                  style={{
                    position: 'absolute',
                    top: 44,
                    left: 0,
                    width: '100%',
                    background: '#fff',
                    border: '1px solid #ccc',
                    borderRadius: 4,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                    zIndex: 10,
                    maxHeight: 180,
                    overflowY: 'auto',
                  }}>
                  {childAccounts.length === 0 ? (
                    <div style={{ padding: 8, color: '#888' }}>No accounts</div>
                  ) : (
                    childAccounts.map((a) => (
                      <label key={a.customer_id} style={{ display: 'block', padding: '6px 12px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={selectedAccounts.includes(a.customer_id)}
                          onChange={e => {
                            if (e.target.checked) {
                              setSelectedAccounts([...selectedAccounts, a.customer_id]);
                            } else {
                              setSelectedAccounts(selectedAccounts.filter(id => id !== a.customer_id));
                            }
                          }}
                          style={{ marginRight: 8 }}
                        />
                        {a.descriptive_name} ({a.customer_id})
                      </label>
                    ))
                  )}
                  <div style={{ textAlign: 'right', padding: 8 }}>
                    <button
                      style={{ ...compactButton, fontSize: 12, padding: '2px 10px', height: 28 }}
                      onClick={() => setShowAccountDropdown(false)}
                      type="button"
                    >Done</button>
                  </div>
                </div>
              )}
            </div>

            <select value={reportType} onChange={(e) => setReportType(e.target.value)} style={compactInput}>
              <option value="campaign">Campaign Performance</option>
              <option value="ad_group">Ad Group Performance</option>
              <option value="ad">Ad Performance</option>
              <option value="keyword">Keyword Performance</option>
              <option value="search_terms">Search Terms Performance</option>
              <option value="landing_page">Landing Page Performance</option>
              <option value="negative_keywords">Negative Keywords Reporting</option>
            </select>

            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={compactInput} />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={compactInput} />

            <button style={loading ? disabledButton : compactButton} onClick={fetchReport} disabled={loading}>
              {loading ? "Fetching..." : "Fetch"}
            </button>
            <button style={summarizing ? disabledButton : compactButton} onClick={fetchSummary} disabled={summarizing || !results.length}>
              {summarizing ? "Summarizing..." : "Summarize"}
            </button>
            <button style={compactButton} onClick={handleSignOut}>Sign Out</button>
          </div>

          {results.length > 0 ? (
            <>
              <div style={{ background: "#f5f5f5", padding: 12, maxHeight: 400, overflowY: "auto", overflowX: "auto", borderRadius: 8, marginBottom: 16 }}>
                <div style={{ minWidth: 900 }}>
                  <GoogleAdsTable data={results} preferredOrder={["account_id","date","campaign_id","campaign_name","impressions","clicks","cost"]} />
                </div>
              </div>
              {summary ? (
                <>
                  <div style={{ width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 32, border: '1px solid #222', marginTop: 12, position: 'relative' }}>
                    <div style={{ position: 'relative', minHeight: 36 }}>
                      <strong style={{ fontSize: 24, color: '#111' }}>Gemini Summary:</strong>
                      <button
                        title="Copy summary"
                        onClick={() => navigator.clipboard.writeText(summary)}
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
                    {/* Date Range and Metrics Section */}
                    <div style={{ marginTop: 18, marginBottom: 18, fontSize: 16, color: '#222', background: '#f8f8f8', borderRadius: 8, padding: 18, border: '1px solid #eee' }}>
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
                    <div style={{ marginTop: 12, fontSize: 18, color: '#111' }}>
                      {/* Clean, point-wise summary like UploadPage */}
                      {(() => {
                        let points = summary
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
                  <GeminiChatBox contextData={summary} persona={persona} />
                </>
              ) : null}
            </>
          ) : (
            <p style={{ fontSize: 13, color: "#666" }}>No report data yet</p>
          )}
        </>
      )}
    </div>
  );
}
