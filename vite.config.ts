import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

/**
 * Build for the extension's *page* contexts: the side panel, the full-page
 * notebook, and the MV3 service worker. These all run on the extension origin,
 * so they may be ES modules and may be code-split.
 *
 * The content script cannot (MV3 forbids ESM content scripts), so it gets its
 * own IIFE build — see vite.content.config.ts.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  build: {
    outDir: 'dist',
    // scripts/build.mjs cleans dist once up front; neither build may empty it,
    // or a rebuild in watch mode would delete the other build's output.
    emptyOutDir: false,
    sourcemap: false,
    target: 'chrome114',
    rollupOptions: {
      input: {
        sidepanel: resolve(import.meta.dirname, 'sidepanel.html'),
        app: resolve(import.meta.dirname, 'app.html'),
        background: resolve(import.meta.dirname, 'src/background/index.ts'),
        // Design harness with sample data, opt-in so it never ships in the
        // extension bundle: CHATCURSO_PREVIEW=1 npm run build
        ...(process.env.CHATCURSO_PREVIEW
          ? { preview: resolve(import.meta.dirname, 'preview.html') }
          : {}),
      },
      output: {
        // The manifest references background.js by name, so it must not be hashed.
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
})
