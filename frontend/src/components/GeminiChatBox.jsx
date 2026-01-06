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
    try {
      const res = await fetch("/api/gemini/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: input,
          csv_data: fullCsv || contextData || "",
          row_count: rowCount || 0,
          col_count: colCount || 0,
          persona: persona || "Data Analyst"
        }),
      });
      const j = await res.json();
      setMessages([
        ...messages,
        userMsg,
        { role: "assistant", content: j.text || j.response },
      ]);
      setInput("");
    } catch {
      setMessages([
        ...messages,
        userMsg,
        { role: "assistant", content: "Error calling Gemini." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Gemini chat UI: full width, centered, after sidebar
  return (
    <div style={{ width: "100%" }}>
      {/* Messages */}
      <div style={{ padding: "16px 32px" }}>
        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              border: "1px solid #222",
              padding: "16px 22px",
              fontSize: 17,
              marginBottom: 8,
              wordBreak: "break-word",
              boxShadow: "none",
              borderRadius: 12,
              background: m.role === "user" ? "#f5f5f5" : "#fff",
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
          borderTop: "1px solid #222",
          padding: "24px 32px",
          background: "#fff",
          borderRadius: "0 0 24px 24px",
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
            padding: "16px 22px",
            fontSize: 17,
            outline: "none",
            marginRight: 16,
            background: "#fff",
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
            border: "1px solid #222",
            borderRadius: "50%",
            width: 40,
            height: 40,
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(44,44,44,0.08)",
            transition: "background 0.2s, box-shadow 0.2s",
            marginRight: 16,
          }}
          title="Upload document"
          onMouseOver={e => e.currentTarget.style.background = '#eee'}
          onMouseOut={e => e.currentTarget.style.background = '#fff'}
        >
          <svg
            width="22"
            height="22"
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
              stroke="#222"
              strokeWidth="1.5"
              fill="#fff"
            />
            <path
              d="M9 7h6M9 11h6M9 15h3"
              stroke="#222"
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
            background: loading || !input.trim() ? "#e0e0e0" : "#222",
            color: loading || !input.trim() ? "#aaa" : "#fff",
            border: "none",
            borderRadius: 20,
            padding: "12px 32px",
            fontWeight: 700,
            fontSize: 17,
            cursor: loading || !input.trim() ? "not-allowed" : "pointer",
            transition: "background 0.2s",
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 70
          }}
        >
          {loading ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="spinner" style={{ fontSize: 20, marginRight: 6 }}>⏳</span> Loading
            </span>
          ) : "Send"}
        </button>
      </form>

    </div>
  );
}
