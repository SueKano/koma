// Genera los iconos PNG de la PWA sin dependencias (solo zlib de Node).
// Uso: pnpm icons
import { crc32, deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const BG = [0x0c, 0x1a, 0x30]
const PAGE_BACK = [0x8f, 0xa9, 0xdc]
const PAGE = [0xff, 0xff, 0xff]
const INK = [0x0c, 0x1a, 0x30]

function pngChunk(type, data) {
  const chunk = Buffer.alloc(12 + data.length)
  chunk.writeUInt32BE(data.length, 0)
  chunk.write(type, 4, 'ascii')
  data.copy(chunk, 8)
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length)
  return chunk
}

// Rectángulo redondeado en coordenadas 0..1; devuelve true si el punto está dentro.
function inRoundRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x > right || y < top || y > bottom) return false
  const nearestX = Math.min(Math.max(x, left + radius), right - radius)
  const nearestY = Math.min(Math.max(y, top + radius), bottom - radius)
  return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= radius * radius
}

// El dibujo queda dentro del 60 % central: válido también como icono maskable.
function colorAt(x, y) {
  if (inRoundRect(x, y, 0.34, 0.3, 0.66, 0.72, 0.035)) {
    // líneas de "texto" y marcapáginas sobre la página delantera
    if (inRoundRect(x, y, 0.4, 0.4, 0.6, 0.43, 0.012)) return INK
    if (inRoundRect(x, y, 0.4, 0.48, 0.6, 0.51, 0.012)) return INK
    if (inRoundRect(x, y, 0.4, 0.56, 0.52, 0.59, 0.012)) return INK
    return PAGE
  }
  if (inRoundRect(x, y, 0.4, 0.25, 0.72, 0.67, 0.035)) return PAGE_BACK
  return BG
}

const SUPERSAMPLING = 4 // por eje, para suavizar bordes
const SAMPLES_PER_PIXEL = SUPERSAMPLING * SUPERSAMPLING

function png(size) {
  const rowLength = size * 3 + 1
  const pixels = Buffer.alloc(rowLength * size)
  for (let pixelY = 0; pixelY < size; pixelY++) {
    const rowStart = pixelY * rowLength
    pixels[rowStart] = 0 // filtro: ninguno
    for (let pixelX = 0; pixelX < size; pixelX++) {
      let red = 0, green = 0, blue = 0
      for (let sampleY = 0; sampleY < SUPERSAMPLING; sampleY++)
        for (let sampleX = 0; sampleX < SUPERSAMPLING; sampleX++) {
          const color = colorAt(
            (pixelX + (sampleX + 0.5) / SUPERSAMPLING) / size,
            (pixelY + (sampleY + 0.5) / SUPERSAMPLING) / size,
          )
          red += color[0]; green += color[1]; blue += color[2]
        }
      const offset = rowStart + 1 + pixelX * 3
      pixels[offset] = red / SAMPLES_PER_PIXEL
      pixels[offset + 1] = green / SAMPLES_PER_PIXEL
      pixels[offset + 2] = blue / SAMPLES_PER_PIXEL
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // profundidad
  ihdr[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(pixels, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const publicDir = new URL('../public/', import.meta.url)
for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(new URL(name, publicDir), png(size))
  console.log('✓', name)
}
