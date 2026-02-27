import React, { useState } from "react";
import ReactMarkdown from "react-markdown";


import { useContext } from "react";
import { SelectionContext } from "../SelectionContext";

export default function GeminiChatBox({ contextData, fullCsv, rowCount, colCount, persona: propPersona }) {
  const { persona: contextPersona } = useContext(SelectionContext);
  const persona = propPersona || contextPersona;
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function sendMessage() {
    if (!input.trim()) return;
    setLoading(true);
    const userMsg = { role: "user", content: input };
    // Advanced system prompt for every chat
    const systemPrompt = `You are an advanced analytics and data science expert. Always provide highly advanced, actionable, and expert-level answers. Use the full data context provided. Avoid generic or simple responses. Give detailed, point-wise, and insightful analysis, using numbers, trends, and advanced reasoning. If relevant, include recommendations, highlight anomalies, and use technical language.`;
    try {
      const res = await fetch("/api/gemini/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: input,
          csv_data: fullCsv || contextData || "",
          row_count: rowCount || 0,
          col_count: colCount || 0,
          persona: persona || "Data Analyst",
          system_prompt: systemPrompt
        }),
      });
      const j = await res.json();
      let assistantMsg = j.text || j.response;
      if (!assistantMsg && j.error) assistantMsg = `Gemini error: ${j.error}`;
      setMessages([
        ...messages,
        userMsg,
        { role: "assistant", content: assistantMsg || "Error calling Gemini." },
      ]);
      setInput("");
    } catch (err) {
      let errMsg = "Error calling Gemini.";
      if (err && err.message) errMsg += ` (${err.message})`;
      setMessages([
        ...messages,
        userMsg,
        { role: "assistant", content: errMsg },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Gemini chat UI: full width, centered, after sidebar
  return (
    <div style={{ marginTop: 12, marginLeft: 20, marginRight: 20, marginBottom: 24, width: 'auto', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(26, 35, 126, 0.1)', border: '1px solid #e0e0e0', overflow: 'hidden', minHeight: 120 }}>
      <div style={{
        background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
        padding: 20,
        color: '#fff',
      }}>
        <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 0, color: '#fff' }}>
          Ask Follow-up Questions
        </div>
      </div>

      {/* Messages */}
      <div style={{ padding: "16px 24px", maxHeight: '400px', overflowY: 'auto' }}>
        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              border: m.role === "user" ? "1px solid #e0e0e0" : "1px solid #b3d1ff",
              padding: "16px 20px",
              fontSize: 15,
              marginBottom: 12,
              wordBreak: "break-word",
              boxShadow: "none",
              borderRadius: 8,
              background: m.role === "user" ? "#f8f9fa" : "#f0f7ff",
              color: "#333",
            }}
          >
            <ReactMarkdown>{m.content}</ReactMarkdown>
          </div>
        ))}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        style={{
          display: "flex",
          alignItems: "center",
          borderTop: "1px solid #e0e0e0",
          padding: "20px 24px",
          background: "#fff",
          borderRadius: "0 0 12px 12px",
          gap: 12,
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about the data..."
          style={{
            flex: 1,
            border: "1px solid #e0e0e0",
            borderRadius: 20,
            padding: "12px 18px",
            fontSize: 14,
            outline: "none",
            background: "#fff",
            color: "#333",
          }}
          disabled={loading}
        />
        {/* Document Icon Upload Button inline */}
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#fff",
            border: "1px solid #1a237e",
            borderRadius: "50%",
            width: 40,
            height: 40,
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(26, 35, 126, 0.15)",
            transition: "background 0.2s, box-shadow 0.2s",
          }}
          title="Upload document"
          onMouseOver={e => {
            e.currentTarget.style.background = '#f0f3ff';
            e.currentTarget.style.boxShadow = '0 2px 12px rgba(26, 35, 126, 0.25)';
          }}
          onMouseOut={e => {
            e.currentTarget.style.background = '#fff';
            e.currentTarget.style.boxShadow = '0 2px 8px rgba(26, 35, 126, 0.15)';
          }}
        >
          <svg
            width="20"
            height="20"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <rect
              x="6"
              y="3"
              width="12"
              height="18"
              rx="2"
              stroke="#1a237e"
              strokeWidth="1.5"
              fill="#fff"
            />
            <path
              d="M9 7h6M9 11h6M9 15h3"
              stroke="#1a237e"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <input
            type="file"
            style={{ display: "none" }}
            onChange={e => alert("Document upload coming soon!")}
          />
        </label>
        <button
          type="submit"
          disabled={loading || !input.trim()}
          style={{
            background: loading || !input.trim() ? "#e8eef7" : "#1a237e",
            color: loading || !input.trim() ? "#999" : "#fff",
            border: "none",
            borderRadius: 20,
            padding: "10px 28px",
            fontWeight: 600,
            fontSize: 14,
            cursor: loading || !input.trim() ? "not-allowed" : "pointer",
            transition: "background 0.2s",
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 70,
            boxShadow: loading || !input.trim() ? "none" : "0 2px 8px rgba(26, 35, 126, 0.2)",
          }}
          onMouseOver={e => {
            if (!loading && input.trim()) {
              e.currentTarget.style.background = '#0d1d6f';
            }
          }}
          onMouseOut={e => {
            if (!loading && input.trim()) {
              e.currentTarget.style.background = '#1a237e';
            }
          }}
        >
          {loading ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 16 }}>⏳</span> Sending
            </span>
          ) : "Send"}
        </button>
      </form>

    </div>
  );
}
