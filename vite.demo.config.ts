import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

/**
 * The public demo site, deployed to GitHub Pages.
 *
 * `root` is deliberately left at the project default. @tailwindcss/vite scans
 * for class usage relative to the root, so pointing it at a subdirectory would
 * silently emit a partial stylesheet: every request still returns 200 and the
 * build logs nothing, but half the page loses its styles.
 *
 * DEMO_BASE is set by CI to the repository subpath. Locally it stays at '/'.
 */
export default defineConfig({
  base: process.env.DEMO_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  server: {
    open: '/demo.html',
  },
  build: {
    outDir: 'dist-demo',
    emptyOutDir: true,
    target: 'chrome114',
    rollupOptions: {
      input: resolve(import.meta.dirname, 'demo.html'),
    },
  },
})
