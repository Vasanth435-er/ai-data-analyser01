import React from "react";
import ReactMarkdown from 'react-markdown';

export default function MultiSourceAIInsights({ aiInsights }) {
  return (
    aiInsights ? (
      <div style={{ background: '#fff', border: '1px solid #222', borderRadius: 8, padding: 16, fontSize: 17, color: '#111', marginBottom: 12 }}>
        <strong>Vertex AI: Unified Insights</strong>
        <div style={{ marginTop: 8 }}><ReactMarkdown>{aiInsights}</ReactMarkdown></div>
      </div>
    ) : null
  );
}
