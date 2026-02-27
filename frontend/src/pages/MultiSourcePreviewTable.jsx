import React from "react";

const PREVIEW_ROW_LIMIT = 100; // Show only first 100 rows in preview

export default function MultiSourcePreviewTable({ mergedPreview }) {
  if (!mergedPreview || !mergedPreview.rows || mergedPreview.rows.length === 0) {
    return <div>No data yet (demo)</div>;
  }
  // Custom column order (example: prioritize key columns)
  let headers = mergedPreview.columns || Object.keys(mergedPreview.rows[0] || {});
  const preferredOrder = [
    'account_id', 'date', 'campaign_id', 'campaign_name', 'impressions', 'clicks', 'cost',
    'Conversion', 'Conversion Value', 'Search Impression Share', 'All Conversion', 'All Conversion Value', 'Revenue', 'Average Order Value', 'Lead Revenue',
    'all_conversions', 'ad_group_id', 'ad_group_name', 'ad_id', 'ad_name', 'keyword', 'search_term', 'landing_page', 'negative_keyword'
  ];
  headers = [
    ...preferredOrder.filter(h => headers.includes(h)),
    ...headers.filter(h => !preferredOrder.includes(h))
  ];

  // Display only first PREVIEW_ROW_LIMIT rows in preview table
  const displayRows = mergedPreview.rows.slice(0, PREVIEW_ROW_LIMIT);
  const totalRows = mergedPreview.rows.length;
  const isLimited = totalRows > PREVIEW_ROW_LIMIT;

  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ background: '#fff', border: '1px solid #222', borderRadius: 8, padding: 16, maxHeight: 400, overflowY: 'auto', overflowX: 'auto' }}>
        <div style={{ minWidth: 900 }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row, i) => (
                <tr key={i} style={{ background: '#fff' }}>
                  {headers.map((h, j) => (
                    <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px', whiteSpace: 'nowrap' }}>{row[h]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {isLimited && (
        <div style={{ marginTop: 12, fontSize: 14, color: '#666', fontStyle: 'italic' }}>
          Showing {PREVIEW_ROW_LIMIT} of {totalRows} rows. Full data ({totalRows} rows) is used in chatbox and summary.
        </div>
      )}
    </div>
  );
}
