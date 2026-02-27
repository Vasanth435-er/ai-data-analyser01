import React from "react";

export default function MultiSourceAIInsights({ aiInsights }) {
  if (!aiInsights) return null;
  // Remove markdown, table symbols, and unwanted section titles
  let points = aiInsights
    .split(/\n|(?<=\.)\s+/)
    .map(p => p.trim())
    .filter(p =>
      p.length > 2 &&
      !/^of course[.!]?$/i.test(p) &&
      !/^as an? (ai|assistant|expert|model)/i.test(p) &&
      !/^here is a summary/i.test(p) &&
      !/^the analysis is based/i.test(p) &&
      !/^executive summary$/i.test(p) &&
      !/^key performance|^metric|^advanced trends|^strategic recommendation|^summary|^recommendation|^insight|^total|^verified|^ad |^campaign |^customer |^negative |^the data |^absence /i.test(p) &&
      !/\|/.test(p) && // Remove any line containing '|'
      /^[A-Z][^.?!]*[.?!]$/.test(p) && // Only show full sentences ending with . ? or !
      p.length > 30 // Only show longer, meaningful insights
    );
  return (
    <div style={{ background: '#fff', border: '1px solid #222', borderRadius: 8, padding: 16, fontSize: 17, color: '#111', marginBottom: 12 }}>
      <strong>Vertex AI: Unified Insights</strong>
      <ul style={{ margin: 0, paddingLeft: 24, marginTop: 8 }}>
        {points.map((point, idx) => (
          <li key={idx} style={{ marginBottom: 8 }}>{point}</li>
        ))}
      </ul>
    </div>
  );
}
