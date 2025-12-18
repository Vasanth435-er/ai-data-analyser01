// src/App.jsx
import React, { useContext, useEffect, useState } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { Heading, Button, Text, Stack } from "@dentsu-ui/components";
 
import DentsuWrapper from "./DentsuWrapper";
import UploadPage from "./pages/UploadPage";
import GcsPage from "./pages/GcsPage";
import GoogleAdsPage from "./pages/GoogleAdsPage";
import MultiSourcePage from "./pages/MultiSourcePage";
 
import { SelectionContext } from "./SelectionContext";
import "./index.css";
 
export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
 
  const { selectionType, setSelectionType, persona, setPersona } = useContext(SelectionContext);
 
  // dataSource now tracks which page is selected (upload | googleads | gcs)
  const [dataSource, setDataSource] = useState(() => {
    const p = window.location.pathname || "/";
    if (p.startsWith("/gcs")) return "gcs";
    if (p.startsWith("/googleads")) return "googleads";
    return "upload";
  });
  // For multi-source selection
  const [multiSources, setMultiSources] = useState([]);
  const SOURCE_OPTIONS = [
    { value: "upload", label: "Upload CSV/Excel" },
    { value: "googleads", label: "Google Ads API" },
    { value: "gcs", label: "From Google Cloud" },
  ];
 
  // keep dataSource in sync when route changes (handles OAuth redirect -> /gcs)
  useEffect(() => {
    const p = location.pathname;
    if (p.startsWith("/gcs")) setDataSource("gcs");
    else if (p.startsWith("/googleads")) setDataSource("googleads");
    else setDataSource("upload");
  }, [location.pathname]);
 
  const PERSONA_OPTIONS = ["Data Analyst", "Business Analyst", "Consultant"];
 
  const goTo = (route, ds) => {
    setDataSource(ds);
    navigate(route);
  };
 
  // If multiple sources are selected, show MultiSourcePage
  const showMultiSourcePage = selectionType === "multiple" && multiSources.length > 1;

  return (
    <div className="app-root">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <Heading level={3} className="sidebar-heading">
          Data Source Options
        </Heading>

        {/* Persona selector */}
        <div className="sidebar-section" style={{ marginBottom: 12 }}>
          <Text small className="muted-label">Choose AI Role</Text>
          <div style={{ marginTop: 8 }}>
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: 6,
                border: "1px solid #d1d5db",
                background: "#fff",
                fontSize: 14
              }}
            >
              {PERSONA_OPTIONS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Selection Type */}
        <div className="sidebar-section">
          <Text small className="muted-label">Choose Selection Type</Text>

          <Stack direction="column" gap={12} className="selection-buttons">
            <Button
              variant="ghost"
              className={`select-btn ${selectionType === "single" ? "active" : ""}`}
              onClick={() => setSelectionType("single")}
            >
              Single Data Source
            </Button>

            <Button
              variant="ghost"
              className={`select-btn ${selectionType === "multiple" ? "active" : ""}`}
              onClick={() => setSelectionType("multiple")}
            >
              Multiple Data Sources
            </Button>
          </Stack>
        </div>

        {/* Multi-Source Data Selection */}
        {selectionType === "multiple" && (
          <div className="sidebar-section">
            <Text small style={{ fontWeight: 700, marginBottom: 6 }}>Multi-Source Data Selection</Text>
            <Text small className="muted-label">Select Data Sources</Text>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {SOURCE_OPTIONS.map(opt => (
                <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={multiSources.includes(opt.value)}
                    onChange={e => {
                      if (e.target.checked) {
                        setMultiSources([...multiSources, opt.value]);
                      } else {
                        setMultiSources(multiSources.filter(v => v !== opt.value));
                      }
                    }}
                    style={{ accentColor: '#2563eb', width: 16, height: 16 }}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            {/* Show selected as chips with remove buttons */}
            {multiSources.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {multiSources.map(val => {
                  const label = SOURCE_OPTIONS.find(o => o.value === val)?.label || val;
                  return (
                    <span key={val} style={{ background: '#222', color: '#fff', borderRadius: 16, padding: '3px 12px', display: 'flex', alignItems: 'center', fontSize: 14 }}>
                      {label}
                      <button
                        onClick={() => setMultiSources(multiSources.filter(v => v !== val))}
                        style={{ marginLeft: 6, background: 'none', border: 'none', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 15 }}
                        title={`Remove ${label}`}
                      >×</button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Choose Data Source (for single mode) */}
        {selectionType === "single" && (
          <div className="sidebar-section">
            <Text small className="muted-label">Choose Data Source</Text>
            <Stack direction="column" gap={12} className="source-buttons">
              <Button
                variant="ghost"
                className={`source-btn ${dataSource === "upload" ? "active" : ""}`}
                onClick={() => goTo("/upload", "upload")}
              >
                Upload CSV/Excel
              </Button>
              <Button
                variant="ghost"
                className={`source-btn ${dataSource === "googleads" ? "active" : ""}`}
                onClick={() => goTo("/googleads", "googleads")}
              >
                Google Ads API
              </Button>
              <Button
                variant="ghost"
                className={`source-btn ${dataSource === "gcs" ? "active" : ""}`}
                onClick={() => goTo("/gcs", "gcs")}
              >
                From Google Cloud
              </Button>
            </Stack>
          </div>
        )}

        <div className="sidebar-footer">
          <Text small>Limit per file: 200MB · CSV, XLSX</Text>
        </div>
      </aside>

      {/* MAIN */}
      <main className="main-content">
        <header className="main-header">
          <DentsuWrapper />
        </header>

        <section className="main-section">
          {showMultiSourcePage ? (
            <MultiSourcePage multiSources={multiSources} />
          ) : (
            <Routes>
              <Route path="/" element={<UploadPage multiSources={multiSources} />} />
              <Route path="/upload" element={<UploadPage multiSources={multiSources} />} />
              <Route path="/googleads" element={<GoogleAdsPage />} />
              <Route path="/gcs" element={<GcsPage />} />
            </Routes>
          )}
        </section>
      </main>
    </div>
  );
}
 