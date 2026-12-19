// Generates the PWA PNG icons from the Bloom favicon source.
// Run with: node scripts/generate-icons.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = path.join(root, 'public')

const svg = await readFile(path.join(publicDir, 'favicon.svg'))

// Full-bleed variant (no rounded transparent corners) for maskable + Apple icons.
const fullBleed = Buffer.from(
  svg
    .toString('utf8')
    .replace(/<rect x="1" y="1"[^>]*\/>/, '')
    .replace('rx="16"', 'rx="0"'),
)

const rounded = async (size) =>
  sharp(svg, { density: 384 }).resize(size, size, { fit: 'contain' }).png({ compressionLevel: 9 }).toBuffer()

const bleed = async (size) =>
  sharp(fullBleed, { density: 384 }).resize(size, size, { fit: 'contain' }).png({ compressionLevel: 9 }).toBuffer()

const outputs = [
  ['pwa-192x192.png', await rounded(192)],
  ['pwa-512x512.png', await rounded(512)],
  // Maskable icons need the important artwork inside the central 80% safe zone.
  ['maskable-512x512.png', await bleed(512)],
  ['apple-touch-icon.png', await bleed(180)],
  ['favicon-32x32.png', await rounded(32)],
]

for (const [name, buffer] of outputs) {
  await writeFile(path.join(publicDir, name), buffer)
  console.log(`wrote public/${name} (${buffer.length} bytes)`)
}

// Keep a copy of the source SVG next to the PNGs for design reference.
await writeFile(path.join(publicDir, 'icon-source.svg'), svg)
