import React, { useState } from "react";

export default function MultiSourceChatBox() {
  const [questions, setQuestions] = useState(["", ""]);

  function handleChange(idx, value) {
    const updated = [...questions];
    updated[idx] = value;
    setQuestions(updated);
  }

  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontWeight: 700, fontSize: 20, marginBottom: 8 }}>Ask a question about your data...</div>
      {questions.map((q, i) => (
        <input
          key={i}
          type="text"
          value={q}
          placeholder="Ask a question about your data..."
          style={{ width: '100%', padding: 12, fontSize: 16, borderRadius: 8, border: '1px solid #ddd', marginBottom: 8 }}
          onChange={e => handleChange(i, e.target.value)}
        />
      ))}
    </div>
  );
}
