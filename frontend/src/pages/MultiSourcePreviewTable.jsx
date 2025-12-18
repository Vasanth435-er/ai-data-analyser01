import React from "react";

export default function MultiSourcePreviewTable({ mergedPreview }) {
  if (!mergedPreview || !mergedPreview.rows || mergedPreview.rows.length === 0) {
    return <div>No data yet (demo)</div>;
  }
  const headers = mergedPreview.columns || Object.keys(mergedPreview.rows[0] || {});
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontWeight: 700, fontSize: 20, marginBottom: 8 }}>Merged Preview Table</div>
      <div style={{ background: '#fff', border: '1px solid #222', borderRadius: 8, padding: 16 }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, background: '#fff' }}>
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={i} style={{ border: '1px solid #222', background: '#fff', color: '#111', padding: '8px 10px', fontWeight: 700 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mergedPreview.rows.map((row, i) => (
              <tr key={i} style={{ background: '#fff' }}>
                {headers.map((h, j) => (
                  <td key={j} style={{ border: '1px solid #222', color: '#111', padding: '8px 10px' }}>{row[h]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
