import React from "react";
import { Heading, Text } from "@dentsu-ui/components";
import { BarChart } from "@dentsu-ui/charts";

// Small error boundary to catch runtime render errors from charts
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 16, border: "1px solid #eee", borderRadius: 8, background: "#fff6f6" }}>
          <strong>Component error</strong>
          <div style={{ marginTop: 8 }}>{String(this.state.error)}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function DentsuWrapper() {
  const [fileUploaded, setFileUploaded] = React.useState(false);
  const [data, setData] = React.useState([]);

  // SAMPLE data if you want visualization after upload
  const barData = [
    { category: "Jan", value: 40 },
    { category: "Feb", value: 55 },
    { category: "Mar", value: 60 },
    { category: "Apr", value: 70 },
  ];

  // Handler for file upload. Here you can add file reading and parsing logic.
  function handleFileChange(e) {
    const file = e.target.files[0];
    if (file) {
      setFileUploaded(true);
      // You can use FileReader to handle CSV/json datasets here
      setData(barData); // For demo: replace with parsed file data in your case
    }
  }

  // Only render chart when file has been uploaded
  const validData = Array.isArray(data) && data.length > 0;

  return (
    <main
      style={{
        padding: 0,
        background: "#fff",
        borderRadius: "12px",
        boxShadow: "0 4px 20px rgba(26, 35, 126, 0.1)",
        border: "none",
        fontFamily: "Inter, system-ui, Arial",
        color: "#111",
        marginBottom: 24,
        maxWidth: 900,
        marginLeft: "auto",
        marginRight: "auto",
        overflow: "hidden",
      }}
    >
      {/* Header with gradient */}
      <header className="dentsu-header">
        <Heading level={2} className="dentsu-title">
          Dentsu AI DataAnalyser
        </Heading>
        <Text className="dentsu-subtitle">
          Easily fetch, store, and analyse Google Ads data with Vertex AI insights — all in one dashboard.
        </Text>
      </header>
      
      {/* Content Section */}
      <div style={{ padding: "40px" }}>
        <div style={{
          background: "#f8f9fa",
          border: "1px solid #e0e0e0",
          borderRadius: 12,
          padding: 32,
          textAlign: "center",
        }}>
          <h3 style={{ fontSize: 20, fontWeight: 700, color: "#1a237e", marginTop: 0, marginBottom: 8 }}>
            Welcome to Data Analysis
          </h3>
          <p style={{ fontSize: 14, color: "#666", margin: "0 0 24px 0", lineHeight: 1.6, maxWidth: 400, marginLeft: "auto", marginRight: "auto" }}>
            Select a data source from the left menu to get started with AI-powered analytics and insights.
          </p>
          <div className="feature-grid">
            <div className="feature-card">
              <div className="feature-icon">📁</div>
              <div className="feature-title">Upload Data</div>
              <div className="feature-desc">CSV or Excel files</div>
            </div>

            <div className="feature-card">
              <div className="feature-icon">🔍</div>
              <div className="feature-title">Analyze</div>
              <div className="feature-desc">AI-powered insights</div>
            </div>

            <div className="feature-card">
              <div className="feature-icon">💡</div>
              <div className="feature-title">Discover</div>
              <div className="feature-desc">Deep insights</div>
            </div>
          </div>
        </div>
      </div>
      {/* ...existing content... */}
    </main>
  );
}
