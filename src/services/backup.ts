/**
 * Backups.
 *
 * Full: a zip (uncompressed, ZIP64) with
 *   manifest.json          metadata of every title
 *   covers/<id>.webp|jpg   thumbnails
 *   files/<id>.cbz         original files
 * Light: only manifest.json (status, progress, tags and titles).
 */
import { clampPage, ESTADOS, normalizeTags, repo, type Estado, type Title } from '../db'
import { duplicateKey } from './import'
import { buildZip, readEntryBlob, readZipEntries, ZipError, type ZipEntry, type ZipInput } from './zip'

// Legacy identifier: changing it would stop already exported backups from importing.
const FORMAT = 'lector-doujins-backup'
const VERSION = 1

interface Manifest {
  format: typeof FORMAT
  version: number
  exportedAt: number
  completo: boolean
  titles: Title[]
}

export interface Backup {
  completo: boolean
  exportedAt: number
  titles: Title[]
  /** Full backups only. */
  source?: Blob
  entries?: Map<string, ZipEntry>
}

export type RestoreMode = 'fusionar' | 'reemplazar'

export interface RestoreResult {
  anadidos: number
  actualizados: number
  omitidos: number
}

export type Progress = (done: number, total: number) => void

const filePath = (id: string) => `files/${id}.cbz`
const coverPath = (id: string, type: string) => `covers/${id}.${type === 'image/webp' ? 'webp' : 'jpg'}`

function manifestBlob(completo: boolean, titles: Title[]): Blob {
  const manifest: Manifest = { format: FORMAT, version: VERSION, exportedAt: Date.now(), completo, titles }
  return new Blob([JSON.stringify(manifest)], { type: 'application/json' })
}

function stamp(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  return `${date}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

export async function exportMetadata(): Promise<{ blob: Blob; fileName: string }> {
  return { blob: manifestBlob(false, await repo.getAll()), fileName: `koma-metadatos-${stamp()}.json` }
}

export async function exportFull(onProgress?: Progress): Promise<{ blob: Blob; fileName: string }> {
  const titles = await repo.getAll()
  const inputs: ZipInput[] = [{ name: 'manifest.json', data: manifestBlob(true, titles) }]
  for (const title of titles) {
    const file = await repo.getFile(title.id)
    if (!file) continue
    const cover = await repo.getCover(title.id)
    if (cover) inputs.push({ name: coverPath(title.id, cover.type), data: cover })
    inputs.push({ name: filePath(title.id), data: file })
  }
  return { blob: await buildZip(inputs, onProgress), fileName: `koma-copia-${stamp()}.zip` }
}

/** Downloads a blob as a file (the Downloads folder on Android). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // The browser needs the URL alive until the download starts.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function isEstado(value: unknown): value is Estado {
  return typeof value === 'string' && (ESTADOS as readonly string[]).includes(value)
}

function nonNegative(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

function sanitizeTitle(input: unknown): Title | undefined {
  if (!input || typeof input !== 'object') return undefined
  const raw = input as Record<string, unknown>
  if (typeof raw.id !== 'string' || !/^[\w-]{1,64}$/.test(raw.id)) return undefined
  const titulo = typeof raw.titulo === 'string' && raw.titulo.trim() ? raw.titulo.trim() : 'Sin título'
  const numPaginas = Math.trunc(nonNegative(raw.numPaginas))
  const title: Title = {
    id: raw.id,
    titulo,
    nombreArchivo: typeof raw.nombreArchivo === 'string' ? raw.nombreArchivo : `${titulo}.cbz`,
    numPaginas,
    estado: isEstado(raw.estado) ? raw.estado : 'sin_leer',
    ultimaPagina: clampPage(nonNegative(raw.ultimaPagina), numPaginas),
    tags: Array.isArray(raw.tags) ? normalizeTags(raw.tags.filter((tag): tag is string => typeof tag === 'string')) : [],
    fechaAnadido: nonNegative(raw.fechaAnadido, Date.now()),
    tamanoBytes: nonNegative(raw.tamanoBytes),
  }
  if (typeof raw.fechaUltimaLectura === 'number' && Number.isFinite(raw.fechaUltimaLectura)) {
    title.fechaUltimaLectura = raw.fechaUltimaLectura
  }
  return title
}

function parseManifest(text: string): Omit<Backup, 'source' | 'entries'> {
  let manifest: Partial<Manifest> | null
  try {
    manifest = JSON.parse(text)
  } catch {
    throw new ZipError('La copia de seguridad está dañada (JSON inválido).')
  }
  if (!manifest || manifest.format !== FORMAT || !Array.isArray(manifest.titles)) {
    throw new ZipError('El archivo no es una copia de seguridad de esta app.')
  }
  if (typeof manifest.version !== 'number' || manifest.version > VERSION) {
    throw new ZipError('La copia se creó con una versión más nueva de la app.')
  }
  return {
    completo: manifest.completo === true,
    exportedAt: typeof manifest.exportedAt === 'number' ? manifest.exportedAt : 0,
    titles: manifest.titles.flatMap((entry) => sanitizeTitle(entry) ?? []),
  }
}

/** Opens a backup (full zip or metadata JSON) without restoring anything yet. */
export async function readBackup(file: Blob): Promise<Backup> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const isZip = head[0] === 0x50 && head[1] === 0x4b
  if (!isZip) return { ...parseManifest(await file.text()), completo: false }
  const entries = new Map((await readZipEntries(file)).map((entry) => [entry.name, entry]))
  const manifestEntry = entries.get('manifest.json')
  if (!manifestEntry) throw new ZipError('El archivo no es una copia de seguridad de esta app.')
  const backup = parseManifest(await (await readEntryBlob(file, manifestEntry)).text())
  return backup.completo ? { ...backup, source: file, entries } : backup
}

/** Merges metadata: the most recently read one wins; the tags are combined. */
function mergeMeta(local: Title, remote: Title, overwrite: boolean): Partial<Title> {
  const remoteWins = overwrite || (remote.fechaUltimaLectura ?? 0) > (local.fechaUltimaLectura ?? 0)
  const winner = remoteWins ? remote : local
  return {
    titulo: winner.titulo,
    estado: winner.estado,
    ultimaPagina: clampPage(winner.ultimaPagina, local.numPaginas),
    fechaUltimaLectura: winner.fechaUltimaLectura,
    tags: overwrite ? remote.tags : normalizeTags([...local.tags, ...remote.tags]),
  }
}

/** Copies a File-backed slice into memory so IndexedDB on mobile does not fail with NotFoundError. */
async function readOwnedBlob(source: Blob, entry: ZipEntry, type: string): Promise<Blob> {
  const blob = await readEntryBlob(source, entry, type)
  return entry.method === 0 ? new Blob([await blob.arrayBuffer()], { type }) : blob
}

async function readCover(source: Blob, entries: Map<string, ZipEntry>, id: string): Promise<Blob | undefined> {
  for (const type of ['image/webp', 'image/jpeg']) {
    const entry = entries.get(coverPath(id, type))
    if (entry) return readOwnedBlob(source, entry, type)
  }
  return undefined
}

export async function restoreBackup(backup: Backup, mode: RestoreMode, onProgress?: Progress): Promise<RestoreResult> {
  const result: RestoreResult = { anadidos: 0, actualizados: 0, omitidos: 0 }
  const { source, entries } = backup
  const full = backup.completo && source && entries

  // 'reemplazar' (replace) only empties the library if the backup includes the files.
  if (full && mode === 'reemplazar') await repo.clear()

  const local = await repo.getAll()
  const byId = new Map(local.map((title) => [title.id, title]))
  const byKey = new Map(local.map((title) => [duplicateKey(title.nombreArchivo, title.tamanoBytes), title]))
  let done = 0

  for (const remote of backup.titles) {
    const existing = byId.get(remote.id) ?? byKey.get(duplicateKey(remote.nombreArchivo, remote.tamanoBytes))
    if (existing) {
      await repo.update(existing.id, mergeMeta(existing, remote, mode === 'reemplazar'))
      result.actualizados++
    } else if (full) {
      const fileEntry = entries.get(filePath(remote.id))
      if (!fileEntry) {
        result.omitidos++
      } else {
        const file = await readOwnedBlob(source, fileEntry, 'application/vnd.comicbook+zip')
        await repo.add(remote, file, await readCover(source, entries, remote.id))
        byId.set(remote.id, remote)
        result.anadidos++
      }
    } else {
      // Light backup: there is no file to restore for this title.
      result.omitidos++
    }
    onProgress?.(++done, backup.titles.length)
  }
  return result
}
