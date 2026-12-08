/** CBZ/ZIP import: one archive at a time, with errors isolated per archive. */
import { repo, type Title } from '../db'
import { baseName, imageType, isHiddenEntry, isSupportedArchive, naturalCompare, openCbz, titleFromFileName } from './cbz'
import { makeCover } from './cover'
import { readEntryBlob, readZipEntries, ZipError, type ZipEntry } from './zip'

export type ImportStatus = 'pendiente' | 'procesando' | 'ok' | 'error' | 'omitido'

export interface ImportItem {
  nombre: string
  status: ImportStatus
  error?: string
}

/** One archive to import: a picked file or an archive inside a bundle. */
export interface ImportSource {
  name: string
  size: number
  /** Archive contents. Archives inside a bundle are only extracted when their turn comes. */
  read(): Promise<Blob>
}

/** Basic duplicate key: same file name and same size. */
export function duplicateKey(nombreArchivo: string, tamanoBytes: number): string {
  return `${nombreArchivo.toLowerCase()}\u0000${tamanoBytes}`
}

export function errorMessage(error: unknown): string {
  if (error instanceof ZipError) return error.message
  // Dexie wraps the quota error in its own type.
  const { name, inner } = (error ?? {}) as { name?: string; inner?: { name?: string } }
  if (name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError') {
    return 'No queda espacio de almacenamiento en el dispositivo.'
  }
  if (error instanceof DOMException && (name === 'NotReadableError' || name === 'NotFoundError')) {
    return 'No se pudo leer el archivo (¿se ha movido, borrado o está en la nube?).'
  }
  return error instanceof Error && error.message ? error.message : 'Error desconocido.'
}

/** A full backup (see backup.ts) has its covers as images, so it would be imported as a comic of covers. */
function isBackup(entries: ZipEntry[]): boolean {
  return entries.some((entry) => entry.name === 'manifest.json') && entries.some((entry) => entry.name.startsWith('files/'))
}

/** The .cbz/.zip archives inside a zip that has no images of its own; empty if it is a regular comic. */
function bundledArchives(entries: ZipEntry[]): ZipEntry[] {
  const visible = entries.filter((entry) => entry.size > 0 && !isHiddenEntry(entry.name))
  if (visible.some((entry) => imageType(entry.name))) return []
  return visible.filter((entry) => isSupportedArchive(entry.name)).sort((a, b) => naturalCompare(a.name, b.name))
}

/** Copies a File-backed slice into memory so IndexedDB on mobile does not fail with NotFoundError. */
async function materialize(blob: Blob): Promise<Blob> {
  return new Blob([await blob.arrayBuffer()], { type: blob.type })
}

/**
 * Turns the picked files into import sources. A zip holding archives instead of images
 * (such as a Google Drive folder download) becomes one source per archive inside it.
 */
export async function expandBundles(files: File[]): Promise<ImportSource[]> {
  const sources: ImportSource[] = []
  for (const file of files) {
    // An unreadable zip is imported as is, so the queue reports the error for that file.
    const entries = isSupportedArchive(file.name) ? await readZipEntries(file).catch(() => []) : []
    if (isBackup(entries)) {
      const error = new ZipError('Es una copia de seguridad: restáurala desde Ajustes → Copia de seguridad.')
      sources.push({ name: file.name, size: file.size, read: () => Promise.reject(error) })
      continue
    }
    const archives = bundledArchives(entries)
    if (archives.length === 0) {
      sources.push({ name: file.name, size: file.size, read: async () => file })
    }
    for (const entry of archives) {
      sources.push({
        name: baseName(entry.name),
        size: entry.size,
        read: async () => {
          const blob = await readEntryBlob(file, entry)
          return entry.method === 0 ? materialize(blob) : blob
        },
      })
    }
  }
  return sources
}

export async function importArchive(source: ImportSource): Promise<Title> {
  if (!isSupportedArchive(source.name)) {
    throw new ZipError('Formato no soportado: solo .cbz y .zip.')
  }
  const file = await source.read()
  const cbz = await openCbz(file)

  // If the first page cannot be decoded the title is still imported, without a cover.
  const cover = await cbz.pageBlob(0).then(makeCover).catch(() => undefined)

  const title: Title = {
    id: crypto.randomUUID(),
    titulo: titleFromFileName(source.name),
    nombreArchivo: source.name,
    numPaginas: cbz.pages.length,
    estado: 'sin_leer',
    ultimaPagina: 0,
    tags: [],
    fechaAnadido: Date.now(),
    tamanoBytes: file.size,
  }
  await repo.add(title, file, cover)
  return title
}

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Sequential queue: never more than one archive in progress (phone memory).
 * `items` is mutated in place so the reactive UI sees the progress.
 */
export async function runImportQueue(
  sources: ImportSource[],
  items: ImportItem[],
  onImported: (title: Title) => void,
): Promise<void> {
  for (let i = 0; i < sources.length; i++) {
    const item = items[i]
    if (item.status !== 'pendiente') continue
    item.status = 'procesando'
    await nextFrame() // let the progress paint before the heavy work
    try {
      onImported(await importArchive(sources[i]))
      item.status = 'ok'
    } catch (error) {
      item.status = 'error'
      item.error = errorMessage(error)
    }
  }
}
