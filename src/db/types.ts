export type Estado = 'sin_leer' | 'leyendo' | 'leido'

/** Lightweight metadata: the only thing the gallery loads. */
export interface Title {
  id: string
  /** Editable; defaults to the file name without its extension. */
  titulo: string
  /** Original file name: detects duplicates even after the title is renamed. */
  nombreArchivo: string
  numPaginas: number
  estado: Estado
  /** 0-based index. */
  ultimaPagina: number
  tags: string[]
  /** Epoch ms. */
  fechaAnadido: number
  fechaUltimaLectura?: number
  tamanoBytes: number
}

/** Thumbnail of the first page (~300 px wide). */
export interface Cover {
  titleId: string
  blob: Blob
}

/** The full original file. */
export interface StoredFile {
  titleId: string
  blob: Blob
}

export const ESTADOS: readonly Estado[] = ['sin_leer', 'leyendo', 'leido']

export const ESTADO_LABEL: Record<Estado, string> = {
  sin_leer: 'Sin leer',
  leyendo: 'Leyendo',
  leido: 'Leído',
}

/** Clamps `pagina` to the valid (0-based) range of a title with `numPaginas` pages. */
export function clampPage(pagina: number, numPaginas: number): number {
  return Math.min(Math.max(0, Math.trunc(pagina)), Math.max(0, numPaginas - 1))
}
