#!/usr/bin/env node
/**
 * Proves the extension's default code path contains no network calls.
 *
 * "It makes no requests" is a claim readers should be able to check rather than
 * take on faith. Card generation is opt-in and does call an API, so a naive grep
 * over dist/ now finds `fetch` and the claim looks false. This walks the *static*
 * import graph from every entry point instead — the code that loads whether or
 * not you ever turn that feature on — and fails if a network API appears there.
 *
 * Chunks reachable only through a dynamic import are reported, not failed: that
 * is exactly where the opt-in code is supposed to live.
 *
 *   node scripts/audit-network.mjs
 */
import { readFile, readdir, rm } from 'node:fs/promises'
import { resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')

/**
 * Checks rather than substrings.
 *
 * `fetch` is also an ordinary method name: KaTeX's parser calls
 * `parser.fetch()` for its next token and declares `fetch(){…}` to do it, and a
 * plain `includes('fetch(')` reported both as network calls. So the fetch check
 * skips property access and method declarations, and looks only for the global
 * being *called* — which is the thing that would actually reach the network.
 */
const NETWORK_APIS = [
  {
    name: 'fetch',
    test(source) {
      for (const match of source.matchAll(/(?<![.\w$])fetch\s*\([^)]{0,200}\)\s*(\{)?/g)) {
        // A `{` right after the argument list is a declaration, not a call.
        if (!match[1]) return true
      }
      return false
    },
  },
  // How a bundled SDK usually reaches it: the global is read off the window
  // and called through a field, which the check above deliberately ignores.
  { name: 'fetch', test: (s) => /(?:globalThis|window|self)\s*\.\s*fetch\b/.test(s) },
  { name: 'XMLHttpRequest', test: (s) => /XMLHttpRequest/.test(s) },
  { name: 'WebSocket', test: (s) => /new WebSocket/.test(s) },
  { name: 'sendBeacon', test: (s) => /sendBeacon\s*\(/.test(s) },
  { name: 'EventSource', test: (s) => /new EventSource/.test(s) },
  { name: 'importScripts', test: (s) => /importScripts\s*\(/.test(s) },
]

const manifestPath = resolve(dist, '.vite/manifest.json')
let manifest
try {
  manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
} catch {
  console.error('  No build manifest. Run `npm run build` first.')
  process.exit(1)
}

/** Files the browser loads without any user action. */
const entries = Object.values(manifest).filter((chunk) => chunk.isEntry)

const eager = new Set()
const deferred = new Set()

function walk(fileName, seen = new Set()) {
  if (seen.has(fileName)) return
  seen.add(fileName)

  const chunk = Object.values(manifest).find((c) => c.file === fileName)
  if (!chunk) return

  eager.add(fileName)
  for (const importKey of chunk.imports ?? []) {
    const target = manifest[importKey]
    if (target) walk(target.file, seen)
  }
  for (const dynamicKey of chunk.dynamicImports ?? []) {
    const target = manifest[dynamicKey]
    if (target) collectDeferred(target.file)
  }
}

function collectDeferred(fileName, seen = new Set()) {
  if (seen.has(fileName)) return
  seen.add(fileName)
  deferred.add(fileName)

  const chunk = Object.values(manifest).find((c) => c.file === fileName)
  // Both edges matter here. The SDK is itself a dynamic import of the
  // generation module, so following only static imports would leave the
  // largest deferred chunk out of the report entirely.
  for (const key of [...(chunk?.imports ?? []), ...(chunk?.dynamicImports ?? [])]) {
    const target = manifest[key]
    if (target) collectDeferred(target.file, seen)
  }
}

for (const entry of entries) walk(entry.file)

// The content script is built separately and has no manifest entry.
for (const name of await readdir(dist)) {
  if (name === 'content.js' || name === 'background.js') eager.add(name)
}

// A chunk shared by both paths is loaded eagerly; eager wins.
for (const file of eager) deferred.delete(file)

let failed = false
console.log('\n  Loaded by default:')
for (const file of [...eager].sort()) {
  const source = await readFile(resolve(dist, file), 'utf8')
  const hits = [...new Set(NETWORK_APIS.filter((api) => api.test(source)).map((api) => api.name))]
  if (hits.length) {
    failed = true
    console.log(`    FAIL  ${file}  ->  ${hits.join(', ')}`)
  } else {
    console.log(`    ok    ${file}`)
  }
}

if (deferred.size) {
  console.log('\n  Loaded only when card generation is switched on:')
  for (const file of [...deferred].sort()) {
    const source = await readFile(resolve(dist, file), 'utf8')
    const names = [...new Set(NETWORK_APIS.filter((api) => api.test(source)).map((api) => api.name))]
    console.log(`    ${basename(file)}${names.length ? `  (uses ${names.join(', ')})` : ''}`)
  }
}

// The manifest is a build artifact, not part of the extension.
await rm(resolve(dist, '.vite'), { recursive: true, force: true })

if (failed) {
  console.error('\n  A network API reached the default code path.\n')
  process.exit(1)
}
console.log('\n  No network API in any file the extension loads by default.\n')
