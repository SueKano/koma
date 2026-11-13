/**
 * Lector y escritor de ZIP con acceso aleatorio sobre un Blob.
 *
 * - Lectura: solo se lee el directorio central y, bajo demanda, los bytes de
 *   la entrada pedida. Nunca se carga el archivo entero en memoria.
 * - Escritura: zip sin compresión (store) compuesto como Blob de partes, de
 *   modo que los blobs originales no se copian a memoria JS. Siempre ZIP64,
 *   para que las copias de seguridad puedan superar los 4 GB.
 */
import { inflateSync } from 'fflate'

export class ZipError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZipError'
  }
}

export interface ZipEntry {
  name: string
  /** 0 = store, 8 = deflate */
  method: number
  flags: number
  crc: number
  compressedSize: number
  size: number
  headerOffset: number
}

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_EOCD = 0x06054b50
const SIG_EOCD64 = 0x06064b50
const SIG_EOCD64_LOCATOR = 0x07064b50
const U32_MAX = 0xffffffff
const U16_MAX = 0xffff

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer())
}

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  if (utf8Flag) return new TextDecoder('utf-8').decode(bytes)
  // Sin flag UTF-8 el nombre puede venir en cualquier codificación antigua.
  for (const enc of ['utf-8', 'shift_jis']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes)
    } catch {
      /* probar la siguiente */
    }
  }
  return new TextDecoder('windows-1252').decode(bytes)
}

/** Lee el directorio central y devuelve todas las entradas del zip. */
export async function readZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const total = blob.size
  if (total < 22) throw new ZipError('El archivo no es un zip válido.')

  // El EOCD está al final, seguido como mucho de un comentario de 64 KiB.
  const tailLen = Math.min(total, 22 + U16_MAX)
  const tailStart = total - tailLen
  const tail = await view(blob, tailStart, total)
  let eocd = -1
  for (let i = tailLen - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === SIG_EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new ZipError('El archivo no es un zip válido o está dañado.')

  let count = tail.getUint16(eocd + 10, true)
  let cdSize = tail.getUint32(eocd + 12, true)
  let cdOffset = tail.getUint32(eocd + 16, true)

  if (count === U16_MAX || cdSize === U32_MAX || cdOffset === U32_MAX) {
    const locPos = tailStart + eocd - 20
    if (locPos >= 0) {
      const loc = await view(blob, locPos, locPos + 20)
      if (loc.getUint32(0, true) === SIG_EOCD64_LOCATOR) {
        const pos = Number(loc.getBigUint64(8, true))
        const e = await view(blob, pos, pos + 56)
        if (e.byteLength === 56 && e.getUint32(0, true) === SIG_EOCD64) {
          count = Number(e.getBigUint64(32, true))
          cdSize = Number(e.getBigUint64(40, true))
          cdOffset = Number(e.getBigUint64(48, true))
        }
      }
    }
  }

  if (cdOffset + cdSize > total) throw new ZipError('El zip está dañado (directorio incompleto).')

  const cd = await view(blob, cdOffset, cdOffset + cdSize)
  const bytes = new Uint8Array(cd.buffer)
  const entries: ZipEntry[] = []
  let p = 0
  while (p + 46 <= cd.byteLength && cd.getUint32(p, true) === SIG_CENTRAL) {
    const flags = cd.getUint16(p + 8, true)
    const method = cd.getUint16(p + 10, true)
    const crc = cd.getUint32(p + 16, true)
    let compressedSize = cd.getUint32(p + 20, true)
    let size = cd.getUint32(p + 24, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    let headerOffset = cd.getUint32(p + 42, true)
    const nameStart = p + 46
    const extraStart = nameStart + nameLen
    const next = extraStart + extraLen + commentLen
    if (next > cd.byteLength) break

    // Campo extra ZIP64: solo trae los valores que desbordaron en la cabecera.
    let x = extraStart
    while (x + 4 <= extraStart + extraLen) {
      const id = cd.getUint16(x, true)
      const len = cd.getUint16(x + 2, true)
      if (id === 0x0001) {
        let q = x + 4
        const end = Math.min(q + len, extraStart + extraLen)
        if (size === U32_MAX && q + 8 <= end) {
          size = Number(cd.getBigUint64(q, true))
          q += 8
        }
        if (compressedSize === U32_MAX && q + 8 <= end) {
          compressedSize = Number(cd.getBigUint64(q, true))
          q += 8
        }
        if (headerOffset === U32_MAX && q + 8 <= end) {
          headerOffset = Number(cd.getBigUint64(q, true))
        }
      }
      x += 4 + len
    }

    entries.push({
      name: decodeName(bytes.subarray(nameStart, extraStart), (flags & 0x800) !== 0),
      method,
      flags,
      crc,
      compressedSize,
      size,
      headerOffset,
    })
    p = next
  }

  if (entries.length === 0 && count > 0) {
    throw new ZipError('El zip está dañado (no se pudo leer su índice).')
  }
  return entries
}

async function dataRange(blob: Blob, entry: ZipEntry): Promise<[number, number]> {
  if (entry.flags & 1) throw new ZipError('El zip está protegido con contraseña.')
  const h = await view(blob, entry.headerOffset, entry.headerOffset + 30)
  if (h.byteLength < 30 || h.getUint32(0, true) !== SIG_LOCAL) {
    throw new ZipError(`Entrada dañada: ${entry.name}`)
  }
  const start = entry.headerOffset + 30 + h.getUint16(26, true) + h.getUint16(28, true)
  const end = start + entry.compressedSize
  if (end > blob.size) throw new ZipError(`Entrada truncada: ${entry.name}`)
  return [start, end]
}

/**
 * Devuelve el contenido de una entrada como Blob. Si la entrada está guardada
 * sin compresión es un `slice` del blob original (sin copiar a memoria).
 */
export async function readEntryBlob(blob: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const [start, end] = await dataRange(blob, entry)
  if (entry.method === 0) return blob.slice(start, end, type)
  if (entry.method !== 8) {
    throw new ZipError(`Método de compresión no soportado en ${entry.name}`)
  }
  const raw = new Uint8Array(await blob.slice(start, end).arrayBuffer())
  let data: Uint8Array
  try {
    data = inflateSync(raw, entry.size > 0 ? { out: new Uint8Array(entry.size) } : undefined)
  } catch {
    throw new ZipError(`No se pudo descomprimir ${entry.name}`)
  }
  return new Blob([data as Uint8Array<ArrayBuffer>], { type })
}

// ───────────────────────────── Escritura ─────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

const CRC_CHUNK = 4 * 1024 * 1024

/** CRC-32 de un Blob leyéndolo por trozos (memoria acotada). */
export async function crc32OfBlob(blob: Blob, onBytes?: (n: number) => void): Promise<number> {
  let c = 0xffffffff
  for (let pos = 0; pos < blob.size; pos += CRC_CHUNK) {
    const chunk = new Uint8Array(await blob.slice(pos, pos + CRC_CHUNK).arrayBuffer())
    for (let i = 0; i < chunk.length; i++) c = CRC_TABLE[(c ^ chunk[i]) & 0xff] ^ (c >>> 8)
    onBytes?.(chunk.length)
  }
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipInput {
  name: string
  data: Blob
}

function dosDateTime(d: Date): [number, number] {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return [time, date]
}

/**
 * Crea un zip sin compresión. El resultado es un Blob compuesto por las
 * cabeceras y los blobs de entrada tal cual, así que no duplica los datos.
 */
export async function buildZip(
  inputs: ZipInput[],
  onProgress?: (bytesDone: number, bytesTotal: number) => void,
): Promise<Blob> {
  const bytesTotal = inputs.reduce((n, i) => n + i.data.size, 0)
  let bytesDone = 0
  const [time, date] = dosDateTime(new Date())
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const central: Uint8Array<ArrayBuffer>[] = []
  let offset = 0

  for (const input of inputs) {
    const name = enc.encode(input.name)
    const size = input.data.size
    const crc = await crc32OfBlob(input.data, (n) => {
      bytesDone += n
      onProgress?.(bytesDone, bytesTotal)
    })

    const local = new Uint8Array(30 + name.length + 20)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, SIG_LOCAL, true)
    lv.setUint16(4, 45, true)
    lv.setUint16(6, 0x800, true) // nombres en UTF-8
    lv.setUint16(8, 0, true) // store
    lv.setUint16(10, time, true)
    lv.setUint16(12, date, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, U32_MAX, true)
    lv.setUint32(22, U32_MAX, true)
    lv.setUint16(26, name.length, true)
    lv.setUint16(28, 20, true)
    local.set(name, 30)
    let x = 30 + name.length
    lv.setUint16(x, 0x0001, true)
    lv.setUint16(x + 2, 16, true)
    lv.setBigUint64(x + 4, BigInt(size), true)
    lv.setBigUint64(x + 12, BigInt(size), true)

    const cen = new Uint8Array(46 + name.length + 28)
    const cv = new DataView(cen.buffer)
    cv.setUint32(0, SIG_CENTRAL, true)
    cv.setUint16(4, 45, true)
    cv.setUint16(6, 45, true)
    cv.setUint16(8, 0x800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, time, true)
    cv.setUint16(14, date, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, U32_MAX, true)
    cv.setUint32(24, U32_MAX, true)
    cv.setUint16(28, name.length, true)
    cv.setUint16(30, 28, true)
    cv.setUint32(42, U32_MAX, true)
    cen.set(name, 46)
    x = 46 + name.length
    cv.setUint16(x, 0x0001, true)
    cv.setUint16(x + 2, 24, true)
    cv.setBigUint64(x + 4, BigInt(size), true)
    cv.setBigUint64(x + 12, BigInt(size), true)
    cv.setBigUint64(x + 20, BigInt(offset), true)

    parts.push(local, input.data)
    central.push(cen)
    offset += local.length + size
  }

  const cdOffset = offset
  const cdSize = central.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(56 + 20 + 22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, SIG_EOCD64, true)
  ev.setBigUint64(4, 44n, true)
  ev.setUint16(12, 45, true)
  ev.setUint16(14, 45, true)
  ev.setBigUint64(24, BigInt(inputs.length), true)
  ev.setBigUint64(32, BigInt(inputs.length), true)
  ev.setBigUint64(40, BigInt(cdSize), true)
  ev.setBigUint64(48, BigInt(cdOffset), true)
  ev.setUint32(56, SIG_EOCD64_LOCATOR, true)
  ev.setBigUint64(64, BigInt(cdOffset + cdSize), true)
  ev.setUint32(72, 1, true)
  ev.setUint32(76, SIG_EOCD, true)
  ev.setUint16(84, U16_MAX, true)
  ev.setUint16(86, U16_MAX, true)
  ev.setUint32(88, U32_MAX, true)
  ev.setUint32(92, U32_MAX, true)

  return new Blob([...parts, ...central, end], { type: 'application/zip' })
}
