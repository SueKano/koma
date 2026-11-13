/** Importación de CBZ/ZIP: un archivo cada vez, con errores aislados por archivo. */
import { repo, type Title } from '../db'
import { isSupportedArchive, openCbz, titleFromFileName } from './cbz'
import { makeCover } from './cover'
import { ZipError } from './zip'

export type ImportStatus = 'pendiente' | 'procesando' | 'ok' | 'error' | 'omitido'

export interface ImportItem {
  nombre: string
  status: ImportStatus
  error?: string
}

/** Clave de duplicado básico: mismo nombre de archivo y mismo tamaño. */
export function duplicateKey(nombreArchivo: string, tamanoBytes: number): string {
  return `${nombreArchivo.toLowerCase()}\u0000${tamanoBytes}`
}

export function errorMessage(e: unknown): string {
  if (e instanceof ZipError) return e.message
  if (e instanceof DOMException && e.name === 'QuotaExceededError') {
    return 'No queda espacio de almacenamiento en el dispositivo.'
  }
  // Dexie envuelve el error de cuota en su propio tipo.
  const inner = (e as { inner?: { name?: string } } | null)?.inner
  if ((e as Error | null)?.name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError') {
    return 'No queda espacio de almacenamiento en el dispositivo.'
  }
  if (e instanceof DOMException && e.name === 'NotReadableError') {
    return 'No se pudo leer el archivo (¿se ha movido o borrado?).'
  }
  return e instanceof Error && e.message ? e.message : 'Error desconocido.'
}

export async function importFile(file: File): Promise<Title> {
  if (!isSupportedArchive(file.name)) {
    throw new ZipError('Formato no soportado: solo .cbz y .zip.')
  }
  const cbz = await openCbz(file)

  // Si la primera página no se puede decodificar se importa igualmente, sin portada.
  let cover: Blob | undefined
  try {
    cover = await makeCover(await cbz.pageBlob(0))
  } catch {
    cover = undefined
  }

  const title: Title = {
    id: crypto.randomUUID(),
    titulo: titleFromFileName(file.name),
    nombreArchivo: file.name,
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

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0))

/**
 * Cola secuencial: nunca hay más de un archivo en proceso (memoria del móvil).
 * `items` se muta en sitio para que la UI reactiva vea el avance.
 */
export async function runImportQueue(
  files: File[],
  items: ImportItem[],
  onImported: (title: Title) => void,
): Promise<void> {
  for (let i = 0; i < files.length; i++) {
    const item = items[i]
    if (item.status !== 'pendiente') continue
    item.status = 'procesando'
    await nextFrame() // deja pintar el progreso antes del trabajo pesado
    try {
      onImported(await importFile(files[i]))
      item.status = 'ok'
    } catch (e) {
      item.status = 'error'
      item.error = errorMessage(e)
    }
  }
}
