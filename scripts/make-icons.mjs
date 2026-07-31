#!/usr/bin/env node
/**
 * Generates the extension icons as PNGs with no image dependencies — everything
 * here is math plus Node's built-in zlib. Each size is rasterized directly at
 * its target resolution rather than downscaled, which keeps the 16px icon crisp.
 *
 *   node scripts/make-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
const SIZES = [16, 32, 48, 128]

const INK = [0x1b, 0x17, 0x20]
const AMBER = [0xe5, 0xb5, 0x67]

// ---------------------------------------------------------------- geometry --
// All shapes are expressed in a unit square so one description serves every size.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Rounded-square backdrop covering the full canvas. */
function inBackdrop(x, y, r = 0.22) {
  const dx = Math.max(r - x, 0, x - (1 - r))
  const dy = Math.max(r - y, 0, y - (1 - r))
  if (dx === 0 || dy === 0) return true
  return dx * dx + dy * dy <= r * r
}

/**
 * A bookmark ribbon: an upright rectangle with a triangular notch cut out of
 * the bottom edge. It stays legible down to 16px, where the mark is only ~5px
 * wide and anything with interior detail turns to mush.
 */
function inBookmark(x, y) {
  const left = 0.335
  const right = 0.665
  const top = 0.195
  const bottom = 0.805
  if (x < left || x > right || y < top || y > bottom) return false

  const apexY = 0.6
  if (y >= apexY) {
    const halfW = (right - left) / 2
    const cx = (left + right) / 2
    const spread = (halfW * (y - apexY)) / (bottom - apexY)
    if (Math.abs(x - cx) <= spread) return false // notch
  }
  return true
}

/** Coverage of a shape at pixel (px, py) via NxN supersampling. */
function coverage(shape, px, py, size, samples = 4) {
  let hits = 0
  for (let sy = 0; sy < samples; sy++) {
    for (let sx = 0; sx < samples; sx++) {
      const x = (px + (sx + 0.5) / samples) / size
      const y = (py + (sy + 0.5) / samples) / size
      if (shape(x, y)) hits++
    }
  }
  return hits / (samples * samples)
}

function rasterize(size) {
  const rgba = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const bg = coverage(inBackdrop, px, py, size)
      const mark = coverage(inBookmark, px, py, size)

      // Composite the mark over the backdrop, then the whole thing over transparent.
      const a = clamp01(bg)
      const m = clamp01(Math.min(mark, bg))
      const i = (py * size + px) * 4
      for (let c = 0; c < 3; c++) {
        rgba[i + c] = Math.round(INK[c] * (1 - m / (a || 1)) + AMBER[c] * (m / (a || 1)))
      }
      rgba[i + 3] = Math.round(a * 255)
    }
  }
  return rgba
}

// --------------------------------------------------------------- png output --

const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(rgba, size) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type: RGBA
  // 10..12 stay zero: deflate, adaptive filtering, no interlace

  // One filter byte (0 = None) per scanline.
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

await mkdir(OUT, { recursive: true })
for (const size of SIZES) {
  const png = encodePng(rasterize(size), size)
  await writeFile(resolve(OUT, `icon-${size}.png`), png)
  console.log(`  icons/icon-${size}.png  (${png.length} bytes)`)
}
