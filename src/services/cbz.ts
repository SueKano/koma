/** CBZ/ZIP reading: picks out the images, sorts them and extracts them on demand. */
import { readEntryBlob, readZipEntries, ZipError, type ZipEntry } from './zip'

// A Map rather than an object: with an object, «x.constructor» would count as an image.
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
  /** Extracts page `index` from the stored archive. */
  pageBlob(index: number): Promise<Blob>
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Natural order: «2.jpg» comes before «10.jpg». */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b)
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/** Hidden files and macOS metadata (._foo.jpg, __MACOSX/…). */
export function isHiddenEntry(path: string): boolean {
  return baseName(path).startsWith('.') || path.includes('__MACOSX/')
}

/** MIME type of a zip entry if it is a visible image. */
export function imageType(path: string): string | undefined {
  const name = baseName(path)
  const dotIndex = name.lastIndexOf('.')
  if (isHiddenEntry(path) || dotIndex < 0) return undefined
  return IMAGE_TYPES.get(name.slice(dotIndex + 1).toLowerCase())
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
