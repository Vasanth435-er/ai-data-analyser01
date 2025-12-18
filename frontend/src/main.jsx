import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { SelectionProvider } from "./SelectionContext"; // make sure path is correct
import "./index.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <SelectionProvider> {/* Wrap App with SelectionProvider */}
        <App />
      </SelectionProvider>
    </BrowserRouter>
  </React.StrictMode>
);
