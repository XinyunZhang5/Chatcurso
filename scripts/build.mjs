#!/usr/bin/env node
/**
 * Builds both halves of the extension into dist/ with one process.
 *
 * Two Vite configs are needed because the page contexts and the content script
 * have incompatible output requirements (ESM + code splitting vs. a single
 * IIFE at a fixed path). Running them from one script lets `--watch` drive both
 * without a `concurrently` dependency, and lets us clean dist exactly once.
 */
import { build } from 'vite'
import { copyFile, rm } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const watch = process.argv.includes('--watch')

await rm(resolve(root, 'dist'), { recursive: true, force: true })

const common = watch ? { build: { watch: {} } } : {}

await build({ root, configFile: resolve(root, 'vite.config.ts'), ...common })
await build({ root, configFile: resolve(root, 'vite.content.config.ts'), ...common })

// The release zip is made from dist/, and MIT asks that the notice travel with
// copies of the software. Without this the downloaded extension has no licence
// in it at all.
await copyFile(resolve(root, 'LICENSE'), resolve(root, 'dist/LICENSE'))

if (watch) {
  console.log('\n  Chatcurso — watching for changes.')
  console.log('  Load unpacked from: ' + resolve(root, 'dist'))
  console.log('  After a rebuild, hit Reload on chrome://extensions to pick it up.\n')
} else {
  console.log('\n  Chatcurso built to ' + resolve(root, 'dist'))
  console.log('  chrome://extensions -> Developer mode -> Load unpacked -> select dist/\n')
}
