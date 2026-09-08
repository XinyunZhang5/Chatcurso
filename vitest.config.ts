import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    // fake-indexeddb stands in for the browser's IndexedDB so the data layer
    // can be tested for real rather than mocked away.
    setupFiles: ['src/test/setup.ts'],
  },
})
