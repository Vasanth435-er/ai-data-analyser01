


import React, { useState, useContext } from "react";
import { SelectionContext } from "../SelectionContext";
import UploadPage from "./UploadPage";
import GoogleAdsPage from "./GoogleAdsPage";
import GcsPage from "./GcsPage";
import MultiSourcePreviewTable from "./MultiSourcePreviewTable";
import MultiSourceMerge from "./MultiSourceMerge";
import GeminiChatBox from "../components/GeminiChatBox";

// Dummy preview fetchers for each source (replace with real API calls)
async function fetchCsvPreview() {
  // Simulate API call
  return { columns: ["First Name", "Last Name", "Gender", "Country", "Age", "Date", "Id"], rows: [
    {"First Name": "Dulce", "Last Name": "Abril", "Gender": "Female", "Country": "United States", "Age": 32, "Date": "15/10/2017", "Id": 1562},
    {"First Name": "Mara", "Last Name": "Hashimoto", "Gender": "Female", "Country": "Great Britain", "Age": 25, "Date": "16/08/2016", "Id": 1582}
  ]};
}
async function fetchGoogleAdsPreview() {
  return { columns: ["account_id", "date", "campaign_id", "campaign_name", "impressions", "clicks", "cost"], rows: [
    {"account_id": "3608294413", "date": "2025-12-01", "campaign_id": "783348178", "campaign_name": "sok_generic_individual_family", "impressions": 839, "clicks": 33, "cost": 1006.09},
    {"account_id": "3608294413", "date": "2025-12-03", "campaign_id": "783348178", "campaign_name": "sok_generic_individual_family", "impressions": 496, "clicks": 29, "cost": 1063.79}
  ]};
}
async function fetchGcsPreview() {
  return { columns: ["colA", "colB", "colC"], rows: [
    {colA: 1, colB: 2, colC: 3},
    {colA: 4, colB: 5, colC: 6}
  ]};
}

export default function MultiSourcePage({ multiSources = [] }) {
    const { persona } = useContext(SelectionContext);
  // State for preview data from each source
  const [csvPreview, setCsvPreview] = useState(null);
  const [googleAdsPreview, setGoogleAdsPreview] = useState(null);
  const [gcsPreview, setGcsPreview] = useState(null);

  // Compute common columns
  const commonColumns = React.useMemo(() => {
    const allCols = [];
    if (csvPreview) allCols.push(new Set(csvPreview.columns));
    if (googleAdsPreview) allCols.push(new Set(googleAdsPreview.columns));
    if (gcsPreview) allCols.push(new Set(gcsPreview.columns));
    if (allCols.length < 2) return [];
    return [...allCols.reduce((a, b) => new Set([...a].filter(x => b.has(x))))];
  }, [csvPreview, googleAdsPreview, gcsPreview]);

  // Start with no columns selected for merge keys
  const [mergeKeys, setMergeKeys] = useState([]);
  React.useEffect(() => {
    setMergeKeys([]);
  }, [commonColumns]);
  const [mergeType, setMergeType] = useState("inner");
  const [keepCommonCols, setKeepCommonCols] = useState(false);
  const [mergedPreview, setMergedPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [summary, setSummary] = useState("");

  // Merge logic for two or more sources
  function doMerge() {
    setLoading(true);
    setTimeout(() => {
      const previews = [csvPreview, googleAdsPreview, gcsPreview].filter(Boolean);
      if (previews.length < 2 || mergeKeys.length === 0) {
        setMergedPreview(null);
        setLoading(false);
        return;
      }
      let merged = previews[0].rows;
      let mergedColumns = new Set(previews[0].columns);
      for (let i = 1; i < previews.length; i++) {
        const nextRows = previews[i].rows;
        const nextColumns = new Set(previews[i].columns);
        mergedColumns = new Set([...mergedColumns, ...nextColumns]);
        const nextIndex = {};
        for (const row of nextRows) {
          const key = mergeKeys.map(k => row[k]).join("||");
          if (!nextIndex[key]) nextIndex[key] = [];
          nextIndex[key].push(row);
        }
        const newMerged = [];
        const usedNextRows = new Set();
        for (const row of merged) {
          const key = mergeKeys.map(k => row[k]).join("||");
          if (nextIndex[key]) {
            for (const match of nextIndex[key]) {
              newMerged.push({ ...row, ...match });
              usedNextRows.add(match);
            }
          } else if (mergeType === "left" || mergeType === "outer") {
            newMerged.push({ ...row });
          }
        }
        if (mergeType === "right" || mergeType === "outer") {
          for (const row of nextRows) {
            if (!usedNextRows.has(row)) {
              newMerged.push({ ...row });
            }
          }
        }
        merged = newMerged;
      }
      let finalColumns = Array.from(mergedColumns);
      if (keepCommonCols && previews.length > 1) {
        finalColumns = previews.map(p => new Set(p.columns)).reduce((a, b) => new Set([...a].filter(x => b.has(x))));
        finalColumns = Array.from(finalColumns);
      }
      const filteredRows = merged.map(row => {
        const obj = {};
        finalColumns.forEach(c => obj[c] = row[c]);
        return obj;
      });
      setMergedPreview({ columns: finalColumns, rows: filteredRows });
      setLoading(false);
    }, 400);
  }

  // Only merge on button click
  function handleMerge(callback) {
    setLoading(true);
    setShowSummary(false);
    setTimeout(() => {
      const previews = [csvPreview, googleAdsPreview, gcsPreview].filter(Boolean);
      if (previews.length < 2 || mergeKeys.length === 0) {
        setMergedPreview(null);
        setLoading(false);
        if (callback) callback(null);
        return;
      }
      let merged = previews[0].rows;
      let mergedColumns = new Set(previews[0].columns);
      for (let i = 1; i < previews.length; i++) {
        const nextRows = previews[i].rows;
        const nextColumns = new Set(previews[i].columns);
        mergedColumns = new Set([...mergedColumns, ...nextColumns]);
        const nextIndex = {};
        for (const row of nextRows) {
          const key = mergeKeys.map(k => row[k]).join("||");
          if (!nextIndex[key]) nextIndex[key] = [];
          nextIndex[key].push(row);
        }
        const newMerged = [];
        const usedNextRows = new Set();
        for (const row of merged) {
          const key = mergeKeys.map(k => row[k]).join("||");
          if (nextIndex[key]) {
            for (const match of nextIndex[key]) {
              newMerged.push({ ...row, ...match });
              usedNextRows.add(match);
            }
          } else if (mergeType === "left" || mergeType === "outer") {
            newMerged.push({ ...row });
          }
        }
        if (mergeType === "right" || mergeType === "outer") {
          for (const row of nextRows) {
            if (!usedNextRows.has(row)) {
              newMerged.push({ ...row });
            }
          }
        }
        merged = newMerged;
      }
      let finalColumns = Array.from(mergedColumns);
      if (keepCommonCols && previews.length > 1) {
        finalColumns = previews.map(p => new Set(p.columns)).reduce((a, b) => new Set([...a].filter(x => b.has(x))));
        finalColumns = Array.from(finalColumns);
      }
      const filteredRows = merged.map(row => {
        const obj = {};
        finalColumns.forEach(c => obj[c] = row[c]);
        return obj;
      });
      const mergedData = { columns: finalColumns, rows: filteredRows };
      setMergedPreview(mergedData);
      setLoading(false);
      if (callback) callback(mergedData);
    }, 400);
  }

  // Real Gemini summary for merged data
  async function handlePreviewSummary() {
    setShowSummary(false);
    handleMerge(async (mergedData) => {
      if (!mergedData || !Array.isArray(mergedData.rows) || !mergedData.rows.length) {
        setSummary("No merged data to summarize. Please ensure you have selected valid sources and performed a merge.");
        setShowSummary(true);
        return;
      }
      if (!mergedData.columns || !mergedData.columns.length) {
        setSummary("No columns found in merged data. Please check your merge settings.");
        setShowSummary(true);
        return;
      }
      setSummary("Summarizing with Gemini...");
      try {
        // Send ALL rows and columns to Gemini
        const allRows = mergedData.rows;
        const allColumns = mergedData.columns;
        // Convert all data to CSV string
        const csvHeader = allColumns.join(",");
        const csvRows = allRows.map(row => allColumns.map(col => JSON.stringify(row[col] ?? "")).join(","));
        const csvData = [csvHeader, ...csvRows].join("\n");
        // Compose a question for Gemini
        const question = `Please provide a clean, advanced, actionable summary of the merged data below.\n- Start with a brief explanation of the merge type and sources involved.\n- Highlight the most important insights, trends, outliers, and anomalies.\n- Note any correlations, missing data, or data quality issues.\n- Provide recommendations or next steps if possible.\n- Make sure each point is clear and easy to understand.\n- Do not use markdown symbols, just plain text. Start each point with a dash (-).`;
        const res = await fetch("/api/gemini/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            csv_data: csvData,
            row_count: allRows.length,
            col_count: allColumns.length
          }),
        });
        const j = await res.json();
        if (j && (j.text || j.response)) {
          // Remove unwanted markdown symbols for a cleaner summary
          let cleanSummary = (j.text || j.response)
            .replace(/[*_$#`~\-]+/g, '') // Remove *, _, $, #, `, ~, -
            .replace(/\n{2,}/g, '\n')   // Collapse multiple newlines
            .replace(/^\s+|\s+$/g, ''); // Trim
          // Add dashes for bullet points if not present
          cleanSummary = cleanSummary.split('\n').map(line => line.trim() ? `- ${line.trim()}` : '').filter(Boolean).join('\n');
          setSummary(cleanSummary);
        } else if (j && j.error) {
          setSummary("Gemini summary unavailable: " + (j.details || j.error || "No summary could be generated for the merged data. Please try with different data or merge settings."));
        } else {
          setSummary("Gemini summary unavailable: No summary could be generated for the merged data. Please try with different data or merge settings.");
        }
      } catch (err) {
        setSummary("Gemini summary unavailable (error: " + (err.message || "unknown") + ")");
      }
      setShowSummary(true);
    });
  }

  return (
    <div style={{ width: '100%' }}>
      <h2 style={{ fontWeight: 700, fontSize: 28, margin: '24px 0 18px 0' }}>Upload Multiple Files</h2>
      {/* Render each selected source's full UI, passing preview handlers */}
      {multiSources.includes('upload') && (
        <div style={{ marginBottom: 32 }}>
          <UploadPage multiSources={multiSources} setPreviewData={setCsvPreview} />
        </div>
      )}
      {multiSources.includes('googleads') && (
        <div style={{ marginBottom: 32 }}>
          <GoogleAdsPage multiSources={multiSources} setPreviewData={setGoogleAdsPreview} />
        </div>
      )}
      {multiSources.includes('gcs') && (
        <div style={{ marginBottom: 32 }}>
          <GcsPage multiSources={multiSources} setPreviewData={setGcsPreview} />
        </div>
      )}

      {/* Merge options if 2+ selected sources and all have preview data */}
      {(multiSources.length > 1 &&
        ((multiSources.includes('upload') ? csvPreview : true) &&
         (multiSources.includes('googleads') ? googleAdsPreview : true) &&
         (multiSources.includes('gcs') ? gcsPreview : true))) && (
        <>
          <div style={{ fontWeight: 700, fontSize: 24, margin: '32px 0 12px 0' }}>Merge & Analyze Selected Datasets</div>
          <MultiSourceMerge
            mergeKeys={mergeKeys}
            setMergeKeys={setMergeKeys}
            mergeType={mergeType}
            setMergeType={setMergeType}
            keepCommonCols={keepCommonCols}
            setKeepCommonCols={setKeepCommonCols}
            onMerge={handleMerge}
            loading={loading}
            commonColumns={commonColumns}
            onPreviewSummary={handlePreviewSummary}
          />
          {mergedPreview && (
            <div style={{ marginTop: 24 }}>
              <div style={{
                background: '#fff',
                border: '1px solid #eee',
                borderRadius: 12,
                boxShadow: '0 2px 16px rgba(0,0,0,0.08)',
                padding: 0,
                maxHeight: 340,
                overflow: 'auto',
                width: '100%',
                minHeight: 80,
              }}>
                <div style={{ minWidth: 600, minHeight: 80, overflow: 'auto' }}>
                  <MultiSourcePreviewTable mergedPreview={mergedPreview} />
                </div>
              </div>
            </div>
          )}
          {/* Loading indicator for summary */}
          {loading && !showSummary && (
            <div style={{ marginTop: 32, fontSize: 20, color: '#2563eb', fontWeight: 600 }}>
              Loading summary...
            </div>
          )}
          {showSummary && (
            <div style={{ marginTop: 32, width: '100%', maxWidth: 900, marginLeft: 'auto', marginRight: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 2px 16px rgba(0,0,0,0.08)', padding: 32, border: '1px solid #eee', position: 'relative' }}>
              <div style={{ fontWeight: 700, fontSize: 24, marginBottom: 18, color: '#111', position: 'relative', minHeight: 36 }}>
                Gemini Summary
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
              {/* Advanced, clean, point-wise Gemini summary (matches UploadPage style) */}
              <div style={{ fontSize: 18, color: '#222', marginBottom: 24, position: 'relative' }}>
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
              <div>
                {/* GeminiChatBox for merged data */}
                <GeminiChatBox contextData={summary.replace(/[*_$#`~\-]+/g, '').replace(/\n{2,}/g, '\n').replace(/^\s+|\s+$/g, '')} persona={persona} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
