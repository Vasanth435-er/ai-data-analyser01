// frontend/src/pages/GoogleAdsPage.jsx

import React, { useState, useContext, useEffect, useRef } from "react";
import { Button } from "@dentsu-ui/components";
// Small modern spinner component
function SmallSpinner({ style = {} }) {
  return (
    <span style={{
      display: 'inline-block',
      width: 18,
      height: 18,
      border: '2.5px solid #b3b7e2',
      borderTop: '2.5px solid #1a237e',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
      marginLeft: 8,
      verticalAlign: 'middle',
      ...style
    }} />
  );
}

// Add spinner keyframes to document head once
if (typeof window !== 'undefined' && !window.__spinnerStyleInjected) {
  const style = document.createElement('style');
  style.innerHTML = `@keyframes spin { 0% { transform: rotate(0deg);} 100% { transform: rotate(360deg);} }`;
  document.head.appendChild(style);
  window.__spinnerStyleInjected = true;
}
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
  // Always force customer_id and ad_id to the beginning, then any custom preferred order
  let customOrder = preferredOrder;
  // Remove if already present
  customOrder = customOrder.filter(h => h !== 'customer_id' && h !== 'ad_id');
  customOrder = ['customer_id', 'ad_id', ...customOrder];
  // For Ad Group Performance, force ad_group_id and ad_group_name after ad_id
  if (customOrder.includes('ad_group_id') && customOrder.includes('ad_group_name')) {
    customOrder = ['customer_id', 'ad_id', 'ad_group_id', 'ad_group_name', ...customOrder.filter(h => h !== 'ad_group_id' && h !== 'ad_group_name' && h !== 'customer_id' && h !== 'ad_id')];
  }
  const orderedHeaders = [
    ...customOrder.filter(h => headers.includes(h)),
    ...headers.filter(h => !customOrder.includes(h))
  ];
  // Format integer columns
  const intColumns = ['impressions', 'clicks', 'cost'];
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13, background: '#fff' }}>
      <thead>
        <tr>
          {orderedHeaders.map((h, i) => (
            <th key={i} style={{ 
              border: '1px solid #e0e0e0', 
              background: '#f0f3ff', 
              color: '#1a237e', 
              padding: '10px 12px', 
              fontWeight: 700, 
              whiteSpace: 'nowrap',
              fontSize: 12,
              letterSpacing: 0.3
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, 100).map((row, i) => (
          <tr key={i} style={{ background: i % 2 === 0 ? '#fff' : '#f9f9f9', borderBottom: '1px solid #e0e0e0' }}>
            {orderedHeaders.map((h, j) => (
              <td key={j} style={{ 
                border: '1px solid #e0e0e0', 
                color: '#333', 
                padding: '8px 12px', 
                whiteSpace: 'nowrap',
                fontSize: 12
              }}>{!isNaN(row[h]) && row[h] !== '' && row[h] !== null ? Math.round(Number(row[h])) : row[h]}</td>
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
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [childAccountsLoading, setChildAccountsLoading] = useState(false);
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
    setAccountsLoading(true);
    try {
      const j = await doFetch("/api/googleads/accounts");
      setAccounts(j.accounts || []);
      setMccs(j.mccs || []);
    } catch (err) {
      console.error("Failed to load accounts:", err);
    } finally {
      setAccountsLoading(false);
    }
  }

  useEffect(() => {
    async function fetchChildAccounts() {
      setChildAccounts([]);
      setSelectedAccounts([]);
      if (!selectedMcc) return;
      setChildAccountsLoading(true);
      try {
        const res = await doFetch(`/api/googleads/child_accounts?mcc_id=${selectedMcc}`);
        setChildAccounts(res.child_accounts || []);
      } catch {
        setChildAccounts([]);
      } finally {
        setChildAccountsLoading(false);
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

  // Helper to convert results array to CSV string for GeminiChatBox
  function convertResultsToCsv(results) {
    if (!Array.isArray(results) || results.length === 0) return '';
    const headers = Object.keys(results[0]);
    const csvRows = [headers.join(",")];
    for (const row of results) {
      csvRows.push(headers.map(h => JSON.stringify(row[h] ?? "")).join(","));
    }
    return csvRows.join("\n");
  }

  // Build a truncated CSV to avoid "text fields too large" errors from Gemini
  function buildLimitedCsv(results, { maxChars = 15000, maxRows = 500 } = {}) {
    if (!Array.isArray(results) || results.length === 0) return '';
    const headers = Object.keys(results[0]);
    const rows = [];
    rows.push(headers.join(','));
    let used = rows[0].length + 1;
    let included = 0;
    for (const row of results) {
      if (included >= maxRows) break;
      const line = headers.map(h => JSON.stringify(row[h] ?? '')).join(',');
      if (used + line.length + 1 > maxChars) break;
      rows.push(line);
      used += line.length + 1;
      included++;
    }
    if (included < results.length) {
      rows.push('"...TRUNCATED: more rows available in UI..."');
    }
    return rows.join('\n');
  }

  const limitedCsv = Array.isArray(results) && results.length > 0 ? buildLimitedCsv(results) : '';

  const compactInput = {
    fontSize: 13,
    borderRadius: 6,
    border: "1px solid #d0d0d0",
    height: 36,
    padding: "6px 12px",
    backgroundColor: "#fff",
    color: "#333",
    fontFamily: "inherit",
  };

  return (
    <div style={{ background: "#fff", borderRadius: 12, boxShadow: "0 2px 12px rgba(0,0,0,0.08)", overflow: "hidden" }}>
      
      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #1a237e 0%, #283593 100%)", padding: "32px 40px", color: "#fff" }}>
        <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: -0.5 }}>
          Google Ads Analytics
        </h2>
      </div>

      <div style={{ padding: "24px 40px" }}>



      {!signedIn ? (
        <div style={{ textAlign: "center", paddingTop: 20, paddingBottom: 20 }}>
          <p style={{ fontSize: 15, color: "#666", marginBottom: 20 }}>
            Connect your Google Ads account to fetch and analyze campaign performance data.
          </p>
          <Button onClick={() => window.open(`${import.meta.env.VITE_API_BASE}/api/auth/google`)}>
            Sign In With Google
          </Button>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, marginBottom: 12 }}>
            Selected MCC Account:{" "}
            <strong>
              {mccs.find((m) => m.customer_id === selectedMcc)?.descriptive_name || "None"} {selectedMcc && `(${selectedMcc})`}
            </strong>
          </div>

          <div style={{ fontSize: 13, marginBottom: 8, fontWeight: 600 }}>Select Ad Account and Report</div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
              <select value={selectedMcc} onChange={(e) => setSelectedMcc(e.target.value)} style={compactInput}>
                <option value="">MCC</option>
                {mccs.map((a) => (
                  <option key={a.customer_id} value={a.customer_id}>
                    {a.descriptive_name} ({a.customer_id})
                  </option>
                ))}
              </select>
              {accountsLoading && <SmallSpinner />}
            </div>

            {/* Custom Ad Account Select Button */}
            <div style={{ position: 'relative', minWidth: 220 }}>
              <button
                style={{
                  backgroundColor: '#fff',
                  color: '#000',
                  borderRadius: 6,
                  border: '1px solid #d0d0d0',
                  width: '100%',
                  textAlign: 'left',
                  height: 36,
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  padding: '6px 12px',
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
                    top: 40,
                    left: 0,
                    width: '100%',
                    background: '#fff',
                    border: '1px solid #d0d0d0',
                    borderRadius: 6,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    zIndex: 10,
                    maxHeight: 200,
                    overflowY: 'auto',
                  }}>
                  {childAccountsLoading ? (
                    <div style={{ padding: 12, textAlign: 'center' }}><SmallSpinner /> Loading accounts...</div>
                  ) : childAccounts.length === 0 ? (
                    <div style={{ padding: 8, color: '#888' }}>No accounts</div>
                  ) : (
                    childAccounts.map((a) => (
                      <label key={a.customer_id} style={{ display: 'block', padding: '8px 12px', cursor: 'pointer', fontSize: 13 }}>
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
                  <div style={{ textAlign: 'right', padding: 8, borderTop: '1px solid #f0f0f0' }}>
                    <Button size="sm" onClick={() => setShowAccountDropdown(false)} type="button">
                      Done
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <select value={reportType} onChange={(e) => setReportType(e.target.value)} style={compactInput}>
              <option value="campaign">Campaign Performance</option>
              <option value="ad_group">Ad Group Performance</option>
              <option value="keyword">Keyword Performance</option>
              <option value="search_terms">Search Terms Performance</option>
              <option value="landing_page">Landing Page Performance</option>
              <option value="negative_keywords">Negative Keywords Reporting</option>
            </select>

            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={compactInput} />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={compactInput} />

            <Button onClick={fetchReport} disabled={loading}>
              {loading ? "Fetching..." : "Fetch"}
            </Button>
            <Button onClick={fetchSummary} disabled={summarizing || !results.length}>
              {summarizing ? "Summarizing..." : "Summarize"}
            </Button>
            <Button onClick={handleSignOut}>Sign Out</Button>
          </div>

          {results.length > 0 ? (
            <>
              <div style={{ background: "#f5f5f5", padding: 12, maxHeight: 400, overflowY: "auto", overflowX: "auto", borderRadius: 8, marginBottom: 16 }}>
                <div style={{ minWidth: 900 }}>
                  <GoogleAdsTable data={results} preferredOrder={["ad_group_id","ad_group_name","account_id","date","campaign_id","campaign_name","impressions","clicks","cost"]} />
                </div>
              </div>
              {summary ? (
                <>
                  <div style={{ width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(26, 35, 126, 0.1)', padding: 32, border: '1px solid #e0e0e0', marginTop: 12, position: 'relative', overflow: 'hidden' }}>
                    <div style={{ 
                      background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
                      padding: '16px 24px',
                      color: '#fff',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginLeft: -32,
                      marginRight: -32,
                      marginTop: -32,
                      marginBottom: 24
                    }}>
                      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#fff' }}>
                        AI Summary
                      </h3>
                      <button
                        title="Copy summary"
                        onClick={() => navigator.clipboard.writeText(summary)}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: '1px solid rgba(255,255,255,0.3)',
                          borderRadius: '50%',
                          width: 32,
                          height: 32,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          color: '#fff',
                        }}
                        onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
                        onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
                      >
                        <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="9" y="9" width="7" height="10" rx="2" stroke="currentColor" strokeWidth="1.5"/><rect x="5" y="5" width="7" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
                      </button>
                    </div>

                    {/* Date Range and Metrics Section */}
                    {(dateRange || verifiedMetrics) && (
                      <div style={{ marginBottom: 18, fontSize: 16, color: '#222', background: '#f8f8f8', borderRadius: 8, padding: 18, border: '1px solid #eee' }}>
                        {dateRange && dateRange.start && dateRange.end && (
                          <div style={{ marginBottom: 8 }}>
                            <strong>Date Range:</strong> {dateRange.start} to {dateRange.end}
                          </div>
                        )}
                        {verifiedMetrics && (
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
                                  <span style={{ fontWeight: 700, fontSize: 17 }}>{displayValue !== null && displayValue !== undefined ? displayValue : '-'}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                    
                    {/* Summary Content */}
                    <div style={{ marginTop: 12, fontSize: 18, color: '#111' }}>
                      {(() => {
                        let clean = summary.replace(/[*#`>|]+/g, '').replace(/\s{2,}/g, ' ').trim();
                        let lines = clean.split(/\n+/).map(l => l.trim()).filter(l => l.length > 2);
                        lines = lines.filter(l => !/^\d+$/.test(l) && !/^https?:\/\//.test(l) && !/^(summary|executive summary|strategic recommendations)$/i.test(l));
                        let seen = new Set();
                        lines = lines.map(l => l.replace(/[.,;:!?]+$/, '')).filter(l => {
                          if (seen.has(l)) return false;
                          seen.add(l);
                          return true;
                        });
                        let bullets = [], paragraphs = [];
                        lines.forEach(line => {
                          const metricMatch = line.match(/^([A-Za-z ]+):?\s*([\d,.]+)$/);
                          if (metricMatch) {
                            // skip metrics
                          } else if (/^(\d+\.|[-–—•])\s|analyzed|metric|total|trend|insight|^key |^ad |^campaign |^customer |^negative |^the data |^absence |^advanced /i.test(line)) {
                            bullets.push(line.replace(/^[-–—•]\s*/, ''));
                          } else {
                            paragraphs.push(line);
                          }
                        });
                        return (
                          <div style={{
                            background: '#fff',
                            borderRadius: 8,
                            padding: 0,
                            marginTop: 8,
                          }}>
                            {paragraphs.length > 0 && (
                              <div style={{marginBottom: 18}}>
                                {paragraphs.map((p, idx) => (
                                  <div key={idx} style={{marginBottom: 10, fontSize: 16, color: '#222', lineHeight: 1.6}}>{p}</div>
                                ))}
                              </div>
                            )}
                            {bullets.length > 0 && (
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 17, color: '#1a237e', marginBottom: 12, marginTop: 10 }}>
                                  Strategic Recommendations
                                </div>
                                <ul style={{ margin: 0, paddingLeft: 0 }}>
                                  {bullets.map((point, idx) => (
                                    <li key={idx} style={{
                                      marginBottom: 10,
                                      fontSize: 15,
                                      color: '#222',
                                      background: 'transparent',
                                      border: 'none',
                                      borderRadius: 0,
                                      padding: '8px 0 8px 0',
                                      listStyle: 'none',
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: 10,
                                    }}>
                                      <span style={{ color: '#1a237e', fontSize: 18, marginTop: 2 }}>•</span>
                                      <span>{point.endsWith('.') ? point : point + '.'}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  {/* GeminiChatBox: Always show, backend handles large data */}
                  <GeminiChatBox 
                    contextData={results}
                    fullCsv={limitedCsv}
                    rowCount={Array.isArray(results) ? results.length : 0}
                    colCount={Array.isArray(results) && results.length > 0 ? Object.keys(results[0]).length : 0}
                    persona={persona}
                  />
                </>
              ) : null}
            </>
          ) : (
            <p style={{ fontSize: 13, color: "#666" }}>No report data yet</p>
          )}
        </>
      )}
      </div>
    </div>
  );
}
