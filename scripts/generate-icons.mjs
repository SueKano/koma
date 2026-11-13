// Genera los iconos PNG de la PWA sin dependencias (solo zlib de Node).
// Uso: pnpm icons
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const BG = [0x0c, 0x1a, 0x30]
const PAGE_BACK = [0x8f, 0xa9, 0xdc]
const PAGE = [0xff, 0xff, 0xff]
const INK = [0x0c, 0x1a, 0x30]

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

// Rectángulo redondeado en coordenadas 0..1; devuelve true si el punto está dentro.
function roundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}

// El dibujo queda dentro del 60 % central: válido también como icono maskable.
function colorAt(x, y) {
  if (roundRect(x, y, 0.34, 0.3, 0.66, 0.72, 0.035)) {
    // líneas de "texto" y marcapáginas sobre la página delantera
    if (roundRect(x, y, 0.4, 0.4, 0.6, 0.43, 0.012)) return INK
    if (roundRect(x, y, 0.4, 0.48, 0.6, 0.51, 0.012)) return INK
    if (roundRect(x, y, 0.4, 0.56, 0.52, 0.59, 0.012)) return INK
    return PAGE
  }
  if (roundRect(x, y, 0.4, 0.25, 0.72, 0.67, 0.035)) return PAGE_BACK
  return BG
}

function png(size) {
  const SS = 4 // supermuestreo para suavizar bordes
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let py = 0; py < size; py++) {
    const row = py * (size * 3 + 1)
    raw[row] = 0
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size)
          r += c[0]; g += c[1]; b += c[2]
        }
      const o = row + 1 + px * 3
      raw[o] = r / (SS * SS); raw[o + 1] = g / (SS * SS); raw[o + 2] = b / (SS * SS)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // profundidad
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const dir = new URL('../public/', import.meta.url)
for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(new URL(name, dir), png(size))
  console.log('✓', name)
}
