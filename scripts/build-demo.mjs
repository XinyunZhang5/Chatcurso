#!/usr/bin/env node
/**
 * Builds the demo site into dist-demo/.
 *
 * Vite names the output after its entry, so demo.html is renamed to index.html:
 * GitHub Pages serves a directory by its index, and the published URL should be
 * the repository root rather than /demo.html.
 */
import { build } from 'vite'
import { rename, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'dist-demo')

await build({ root, configFile: resolve(root, 'vite.demo.config.ts') })

await rename(resolve(out, 'demo.html'), resolve(out, 'index.html'))

// Pages runs the output through Jekyll by default, which drops files and
// directories beginning with an underscore.
await writeFile(resolve(out, '.nojekyll'), '')

console.log(`\n  Demo built to ${out}`)
console.log(`  base: ${process.env.DEMO_BASE ?? '/'}\n`)
