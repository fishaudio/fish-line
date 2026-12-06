import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { defineConfig } from "vitest/config";

const tailwindConfig = fileURLToPath(new URL("./tailwind.config.ts", import.meta.url));

/**
 * Open-source Fish Line self-host web launcher.
 * Compiled into `dist/` and served directly by `fish-line-server` on one port
 * (or proxied via `WEB_DEV_PROXY_URL` during frontend development).
 */
export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  return {
    base: demo ? "./" : "/",
    plugins: [react()],
    css: {
      postcss: {
        plugins: [tailwindcss({ config: tailwindConfig }), autoprefixer()],
      },
    },
    resolve: { dedupe: ["react", "react-dom", "@tanstack/react-query", "i18next", "react-i18next"] },
    build: {
      outDir: demo ? "dist-demo" : "dist",
      emptyOutDir: true,
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks: {
            livekit: ["livekit-client"],
            react: ["react", "react-dom", "react-dom/client", "@tanstack/react-query"],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/api": "http://localhost:8787",
        "/health": "http://localhost:8787",
        "/healthz": "http://localhost:8787",
        "/ws": { target: "ws://localhost:8787", ws: true },
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["../../packages/web-ui/src/test-setup.ts"],
      css: false,
    },
  };
});
