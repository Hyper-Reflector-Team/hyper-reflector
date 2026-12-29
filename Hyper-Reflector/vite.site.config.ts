import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The website. Upload the contents of dist-site/pools to hyper-reflector.com/pools.
// `npm run site` needs a backend that allows it: set VITE_SITE_API_URL here, and VNEW_WEB_ORIGINS on the backend.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: false,
  cacheDir: "node_modules/.vite-site",
  server: { port: 1430, strictPort: true, host: "127.0.0.1", open: "/pools/", watch: { ignored: ["**/src-tauri/**"] } },
  build: {
    outDir: "dist-site",
    assetsDir: "pools/assets",
    rollupOptions: { input: "pools/index.html" },
  },
});
