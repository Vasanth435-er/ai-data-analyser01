import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const COMPONENTS_PKG = "@dentsu-ui/components";
const CHARTS_PKG = "@dentsu-ui/charts";
const SHEETS_PKG = "@dentsu-ui/spreadsheets";
const PLANNER_PKG = "@dentsu-ui/planner";
const DENTSU_PKG = [PLANNER_PKG, COMPONENTS_PKG, CHARTS_PKG, SHEETS_PKG];

export default defineConfig({
  plugins: [react()],

  define: {
    "process.env": {},
  },

  // --------------------------------------------------
  // ✅ DEV SERVER + PROXY CONFIG
  // --------------------------------------------------
  server: {
    port: 5173,
    strictPort: true,
    historyApiFallback: true,

    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
        secure: false,
      },
      "/auth": {
        target: "http://localhost:5000",
        changeOrigin: true,
        secure: false,
      },
      // Removed /googleads and /gcs proxy to fix SPA reload 404
    },
    // Fallback to index.html for SPA routes
    fs: {
      allow: [".."],
    },
    historyApiFallback: true,
  },

  // --------------------------------------------------
  // ✅ Fix Dentsu UI optimization issues
  // --------------------------------------------------
  optimizeDeps: {
    include: [...DENTSU_PKG, "rsuite"],
  },

  ssr: {
    noExternal: [...DENTSU_PKG, "rsuite"],
  },

  // --------------------------------------------------
  // ✅ Production build settings
  // --------------------------------------------------
  build: {
    outDir: "dist",
    emptyOutDir: true,

    // Fix 404 errors on refresh after deployment
    base: "./",
  },
});
