import { defineConfig } from 'vite'
import { resolve } from 'node:path'

/**
 * The content script must be a single self-contained IIFE at a stable path:
 * MV3 does not support ES module content scripts, and the manifest hard-codes
 * the filename. No Tailwind here — the in-page UI is a shadow DOM with its own
 * inlined stylesheet so it can never inherit or leak page styles.
 */
export default defineConfig({
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  // public/ is copied by the page build; copying it twice would race.
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: false,
    target: 'chrome114',
    rollupOptions: {
      input: resolve(import.meta.dirname, 'src/content/index.ts'),
      output: {
        format: 'iife',
        entryFileNames: 'content.js',
        inlineDynamicImports: true,
      },
    },
  },
})
