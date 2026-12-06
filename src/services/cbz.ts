/** Lectura de CBZ/ZIP: filtra las imágenes, las ordena y las extrae bajo demanda. */
import { readEntryBlob, readZipEntries, ZipError, type ZipEntry } from './zip'

// Un Map y no un objeto: con un objeto, «x.constructor» se tomaría por imagen.
const IMAGE_TYPES = new Map([
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
  ['avif', 'image/avif'],
])

export interface CbzPage {
  name: string
  type: string
  entry: ZipEntry
}

export interface Cbz {
  pages: CbzPage[]
  /** Extrae la página `index` del archivo guardado. */
  pageBlob(index: number): Promise<Blob>
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Orden natural: «2.jpg» va antes que «10.jpg». */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b)
}

function imageType(name: string): string | undefined {
  const baseName = name.slice(name.lastIndexOf('/') + 1)
  // Archivos ocultos y metadatos de macOS (._foo.jpg, __MACOSX/…)
  if (baseName.startsWith('.') || name.includes('__MACOSX/')) return undefined
  const dotIndex = baseName.lastIndexOf('.')
  if (dotIndex < 0) return undefined
  return IMAGE_TYPES.get(baseName.slice(dotIndex + 1).toLowerCase())
}

export async function openCbz(blob: Blob): Promise<Cbz> {
  const entries = await readZipEntries(blob)
  const pages: CbzPage[] = []
  for (const entry of entries) {
    const type = imageType(entry.name)
    if (type && entry.size > 0) pages.push({ name: entry.name, type, entry })
  }
  if (pages.length === 0) throw new ZipError('El archivo no contiene imágenes.')
  pages.sort((a, b) => naturalCompare(a.name, b.name))

  return {
    pages,
    pageBlob(index) {
      const page = pages[index]
      if (!page) return Promise.reject(new ZipError('Página fuera de rango.'))
      return readEntryBlob(blob, page.entry, page.type)
    },
  }
}

const ARCHIVE_EXTENSION = /\.(cbz|zip)$/i

export function isSupportedArchive(fileName: string): boolean {
  return ARCHIVE_EXTENSION.test(fileName)
}

export function titleFromFileName(fileName: string): string {
  return fileName.replace(ARCHIVE_EXTENSION, '').trim() || fileName
}
