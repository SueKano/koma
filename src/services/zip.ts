/**
 * ZIP reader and writer with random access over a Blob.
 *
 * - Reading: only the central directory is read, plus the bytes of each
 *   requested entry on demand. The whole file is never loaded into memory.
 * - Writing: an uncompressed (store) zip built as a Blob of parts, so the
 *   original blobs are never copied into JS memory. Always ZIP64, so
 *   backups can go over 4 GB.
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
const FLAG_UTF8 = 0x800
const ZIP64_EXTRA_ID = 0x0001

// Fixed size of each structure, without the name, extra field or comment.
const LOCAL_HEADER_SIZE = 30
const CENTRAL_HEADER_SIZE = 46
const EOCD_SIZE = 22
const EOCD64_SIZE = 56
const EOCD64_LOCATOR_SIZE = 20

async function readView(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer())
}

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  if (utf8Flag) return new TextDecoder('utf-8').decode(bytes)
  // Without the UTF-8 flag the name may use any legacy encoding.
  for (const encoding of ['utf-8', 'shift_jis']) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes)
    } catch {
      /* try the next one */
    }
  }
  return new TextDecoder('windows-1252').decode(bytes)
}

/** Reads the central directory and returns every entry in the zip. */
export async function readZipEntries(blob: Blob): Promise<ZipEntry[]> {
  if (blob.size < EOCD_SIZE) throw new ZipError('El archivo no es un zip válido.')

  // The EOCD is at the end, followed by at most a 64 KiB comment.
  const tailLength = Math.min(blob.size, EOCD_SIZE + U16_MAX)
  const tailStart = blob.size - tailLength
  const tail = await readView(blob, tailStart, blob.size)
  let eocdPos = -1
  for (let pos = tailLength - EOCD_SIZE; pos >= 0; pos--) {
    if (tail.getUint32(pos, true) === SIG_EOCD) {
      eocdPos = pos
      break
    }
  }
  if (eocdPos < 0) throw new ZipError('El archivo no es un zip válido o está dañado.')

  let entryCount = tail.getUint16(eocdPos + 10, true)
  let directorySize = tail.getUint32(eocdPos + 12, true)
  let directoryOffset = tail.getUint32(eocdPos + 16, true)

  if (entryCount === U16_MAX || directorySize === U32_MAX || directoryOffset === U32_MAX) {
    const locatorPos = tailStart + eocdPos - EOCD64_LOCATOR_SIZE
    if (locatorPos >= 0) {
      const locator = await readView(blob, locatorPos, locatorPos + EOCD64_LOCATOR_SIZE)
      if (locator.getUint32(0, true) === SIG_EOCD64_LOCATOR) {
        const eocd64Pos = Number(locator.getBigUint64(8, true))
        const eocd64 = await readView(blob, eocd64Pos, eocd64Pos + EOCD64_SIZE)
        if (eocd64.byteLength === EOCD64_SIZE && eocd64.getUint32(0, true) === SIG_EOCD64) {
          entryCount = Number(eocd64.getBigUint64(32, true))
          directorySize = Number(eocd64.getBigUint64(40, true))
          directoryOffset = Number(eocd64.getBigUint64(48, true))
        }
      }
    }
  }

  if (directoryOffset + directorySize > blob.size) throw new ZipError('El zip está dañado (directorio incompleto).')

  const directory = await readView(blob, directoryOffset, directoryOffset + directorySize)
  const directoryBytes = new Uint8Array(directory.buffer)
  const entries: ZipEntry[] = []
  let pos = 0
  while (pos + CENTRAL_HEADER_SIZE <= directory.byteLength && directory.getUint32(pos, true) === SIG_CENTRAL) {
    const flags = directory.getUint16(pos + 8, true)
    const method = directory.getUint16(pos + 10, true)
    const crc = directory.getUint32(pos + 16, true)
    let compressedSize = directory.getUint32(pos + 20, true)
    let size = directory.getUint32(pos + 24, true)
    const nameLength = directory.getUint16(pos + 28, true)
    const extraLength = directory.getUint16(pos + 30, true)
    const commentLength = directory.getUint16(pos + 32, true)
    let headerOffset = directory.getUint32(pos + 42, true)
    const nameStart = pos + CENTRAL_HEADER_SIZE
    const extraStart = nameStart + nameLength
    const extraEnd = extraStart + extraLength
    const nextPos = extraEnd + commentLength
    if (nextPos > directory.byteLength) break

    // ZIP64 extra field: it only holds the values that overflowed in the header.
    let fieldPos = extraStart
    while (fieldPos + 4 <= extraEnd) {
      const fieldId = directory.getUint16(fieldPos, true)
      const fieldLength = directory.getUint16(fieldPos + 2, true)
      if (fieldId === ZIP64_EXTRA_ID) {
        let valuePos = fieldPos + 4
        const fieldEnd = Math.min(valuePos + fieldLength, extraEnd)
        const fromZip64 = (value: number) => {
          if (value !== U32_MAX || valuePos + 8 > fieldEnd) return value
          const wide = Number(directory.getBigUint64(valuePos, true))
          valuePos += 8
          return wide
        }
        size = fromZip64(size)
        compressedSize = fromZip64(compressedSize)
        headerOffset = fromZip64(headerOffset)
      }
      fieldPos += 4 + fieldLength
    }

    entries.push({
      name: decodeName(directoryBytes.subarray(nameStart, extraStart), (flags & FLAG_UTF8) !== 0),
      method,
      flags,
      crc,
      compressedSize,
      size,
      headerOffset,
    })
    pos = nextPos
  }

  if (entries.length === 0 && entryCount > 0) {
    throw new ZipError('El zip está dañado (no se pudo leer su índice).')
  }
  return entries
}

async function dataRange(blob: Blob, entry: ZipEntry): Promise<[number, number]> {
  if (entry.flags & 1) throw new ZipError('El zip está protegido con contraseña.')
  const header = await readView(blob, entry.headerOffset, entry.headerOffset + LOCAL_HEADER_SIZE)
  if (header.byteLength < LOCAL_HEADER_SIZE || header.getUint32(0, true) !== SIG_LOCAL) {
    throw new ZipError(`Entrada dañada: ${entry.name}`)
  }
  const start = entry.headerOffset + LOCAL_HEADER_SIZE + header.getUint16(26, true) + header.getUint16(28, true)
  const end = start + entry.compressedSize
  if (end > blob.size) throw new ZipError(`Entrada truncada: ${entry.name}`)
  return [start, end]
}

/**
 * Returns the contents of an entry as a Blob. An uncompressed entry is a
 * `slice` of the original blob (nothing is copied into memory).
 */
export async function readEntryBlob(blob: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const [start, end] = await dataRange(blob, entry)
  if (entry.method === 0) return blob.slice(start, end, type)
  if (entry.method !== 8) {
    throw new ZipError(`Método de compresión no soportado en ${entry.name}`)
  }
  const compressed = new Uint8Array(await blob.slice(start, end).arrayBuffer())
  let inflated: Uint8Array
  try {
    inflated = inflateSync(compressed, entry.size > 0 ? { out: new Uint8Array(entry.size) } : undefined)
  } catch {
    throw new ZipError(`No se pudo descomprimir ${entry.name}`)
  }
  return new Blob([inflated as Uint8Array<ArrayBuffer>], { type })
}

/**
 * Like `readEntryBlob`, but an uncompressed entry is copied into memory
 * instead of being a slice of `source`. Mobile Chrome mishandles slices of
 * disk-backed blobs (a File, or a blob read from IndexedDB): storing one fails
 * with NotFoundError, and the vertical reader showed one page in place of
 * another.
 */
export async function readOwnedBlob(source: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const blob = await readEntryBlob(source, entry, type)
  return entry.method === 0 ? new Blob([await blob.arrayBuffer()], { type }) : blob
}

// ────────────────────────────── Writing ──────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let byte = 0; byte < 256; byte++) {
    let crc = byte
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
    table[byte] = crc
  }
  return table
})()

const CRC_CHUNK = 4 * 1024 * 1024

/** CRC-32 of a Blob, read in chunks (bounded memory). */
async function crc32OfBlob(blob: Blob, onBytes: (byteCount: number) => void): Promise<number> {
  let crc = 0xffffffff
  for (let pos = 0; pos < blob.size; pos += CRC_CHUNK) {
    const chunk = new Uint8Array(await blob.slice(pos, pos + CRC_CHUNK).arrayBuffer())
    for (let i = 0; i < chunk.length; i++) crc = CRC_TABLE[(crc ^ chunk[i]) & 0xff] ^ (crc >>> 8)
    onBytes(chunk.length)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export interface ZipInput {
  name: string
  data: Blob
}

function dosDateTime(when: Date): [number, number] {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)
  const date = ((Math.max(when.getFullYear(), 1980) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
  return [time, date]
}

/**
 * Builds an uncompressed zip. The result is a Blob made of the headers and
 * the input blobs as they are, so the data is not duplicated.
 */
export async function buildZip(
  inputs: ZipInput[],
  onProgress?: (bytesDone: number, bytesTotal: number) => void,
): Promise<Blob> {
  const bytesTotal = inputs.reduce((sum, input) => sum + input.data.size, 0)
  let bytesDone = 0
  const [time, date] = dosDateTime(new Date())
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const centralHeaders: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  let directorySize = 0

  for (const input of inputs) {
    const name = encoder.encode(input.name)
    const size = input.data.size
    const crc = await crc32OfBlob(input.data, (byteCount) => {
      bytesDone += byteCount
      onProgress?.(bytesDone, bytesTotal)
    })

    const local = new Uint8Array(LOCAL_HEADER_SIZE + name.length + 20)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, SIG_LOCAL, true)
    localView.setUint16(4, 45, true)
    localView.setUint16(6, FLAG_UTF8, true)
    localView.setUint16(8, 0, true) // store
    localView.setUint16(10, time, true)
    localView.setUint16(12, date, true)
    localView.setUint32(14, crc, true)
    localView.setUint32(18, U32_MAX, true)
    localView.setUint32(22, U32_MAX, true)
    localView.setUint16(26, name.length, true)
    localView.setUint16(28, 20, true)
    local.set(name, LOCAL_HEADER_SIZE)
    const localExtra = LOCAL_HEADER_SIZE + name.length
    localView.setUint16(localExtra, ZIP64_EXTRA_ID, true)
    localView.setUint16(localExtra + 2, 16, true)
    localView.setBigUint64(localExtra + 4, BigInt(size), true)
    localView.setBigUint64(localExtra + 12, BigInt(size), true)

    const central = new Uint8Array(CENTRAL_HEADER_SIZE + name.length + 28)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, SIG_CENTRAL, true)
    centralView.setUint16(4, 45, true)
    centralView.setUint16(6, 45, true)
    centralView.setUint16(8, FLAG_UTF8, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint16(12, time, true)
    centralView.setUint16(14, date, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, U32_MAX, true)
    centralView.setUint32(24, U32_MAX, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint16(30, 28, true)
    centralView.setUint32(42, U32_MAX, true)
    central.set(name, CENTRAL_HEADER_SIZE)
    const centralExtra = CENTRAL_HEADER_SIZE + name.length
    centralView.setUint16(centralExtra, ZIP64_EXTRA_ID, true)
    centralView.setUint16(centralExtra + 2, 24, true)
    centralView.setBigUint64(centralExtra + 4, BigInt(size), true)
    centralView.setBigUint64(centralExtra + 12, BigInt(size), true)
    centralView.setBigUint64(centralExtra + 20, BigInt(offset), true)

    parts.push(local, input.data)
    centralHeaders.push(central)
    offset += local.length + size
    directorySize += central.length
  }

  const directoryOffset = offset
  const end = new Uint8Array(EOCD64_SIZE + EOCD64_LOCATOR_SIZE + EOCD_SIZE)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, SIG_EOCD64, true)
  endView.setBigUint64(4, 44n, true)
  endView.setUint16(12, 45, true)
  endView.setUint16(14, 45, true)
  endView.setBigUint64(24, BigInt(inputs.length), true)
  endView.setBigUint64(32, BigInt(inputs.length), true)
  endView.setBigUint64(40, BigInt(directorySize), true)
  endView.setBigUint64(48, BigInt(directoryOffset), true)
  endView.setUint32(56, SIG_EOCD64_LOCATOR, true)
  endView.setBigUint64(64, BigInt(directoryOffset + directorySize), true)
  endView.setUint32(72, 1, true)
  endView.setUint32(76, SIG_EOCD, true)
  endView.setUint16(84, U16_MAX, true)
  endView.setUint16(86, U16_MAX, true)
  endView.setUint32(88, U32_MAX, true)
  endView.setUint32(92, U32_MAX, true)

  return new Blob([...parts, ...centralHeaders, end], { type: 'application/zip' })
}
