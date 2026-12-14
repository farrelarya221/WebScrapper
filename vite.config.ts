import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build as viteBuild, defineConfig, type Plugin } from "vite";

/**
 * Membangun background service worker (ESM) dan content script (IIFE self-contained)
 * serta menyalin manifest.json ke dist/ agar langsung siap di-load di chrome://extensions.
 */
function chromeExtensionScriptsPlugin(): Plugin {
  let isBuild = false;

  return {
    name: "chrome-extension-scripts",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    async closeBundle() {
      if (!isBuild) return;

      const rootDir = __dirname;
      const distDir = resolve(rootDir, "dist");
      if (!existsSync(distDir)) {
        mkdirSync(distDir, { recursive: true });
      }

      // 1. Build background service worker sebagai bundle tunggal ESM
      await viteBuild({
        configFile: false,
        root: rootDir,
        publicDir: false,
        logLevel: "warn",
        build: {
          outDir: resolve(distDir, "background"),
          emptyOutDir: true,
          sourcemap: false,
          minify: "esbuild",
          lib: {
            entry: resolve(rootDir, "src/background/serviceWorker.ts"),
            formats: ["es"],
            fileName: () => "serviceWorker.js",
          },
          rollupOptions: {
            output: {
              inlineDynamicImports: true,
            },
          },
        },
      });

      // 2. Build content script sebagai bundle tunggal IIFE (wajib di MV3 tanpa loader eksternal)
      await viteBuild({
        configFile: false,
        root: rootDir,
        publicDir: false,
        logLevel: "warn",
        build: {
          outDir: resolve(distDir, "content"),
          emptyOutDir: true,
          sourcemap: false,
          minify: "esbuild",
          lib: {
            entry: resolve(rootDir, "src/content/scraper.ts"),
            name: "MapsLeadScraper",
            formats: ["iife"],
            fileName: () => "scraper.js",
          },
          rollupOptions: {
            output: {
              inlineDynamicImports: true,
            },
          },
        },
      });

      // 3. Salin manifest.json ke dist/
      copyFileSync(
        resolve(rootDir, "manifest.json"),
        resolve(distDir, "manifest.json"),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), chromeExtensionScriptsPlugin()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        sidepanel: resolve(__dirname, "sidepanel.html"),
      },
    },
  },
});
