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
        padding: "32px 24px",
        background: "#fff",
        borderRadius: "12px",
        boxShadow: "0 2px 16px rgba(0,0,0,0.08)",
        border: "1px solid #222",
        fontFamily: "Inter, system-ui, Arial",
        color: "#111",
        marginBottom: 24,
        maxWidth: 900,
        marginLeft: "auto",
        marginRight: "auto",
      }}
    >
      <header
        style={{
          marginBottom: 24,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
  <Heading 
    level={2} 
    style={{ 
      marginBottom: 8, 
      color: "#111", 
      fontWeight: "bold", 
      fontSize: 32  // bigger heading
    }}
  >
    Dentsu AI DataAnalyser
  </Heading>

  <Text style={{ color: "#444", fontSize: 16 }}>
    Easily fetch, store, and analyse Google Ads data with Vertex AI insights — all in one dashboard.
  </Text>
</div>

        {/* Deploy button removed as requested */}
      </header>
      {/* ...existing content... */}
    </main>
  );
}
