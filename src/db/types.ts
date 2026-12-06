export type Estado = 'sin_leer' | 'leyendo' | 'leido'

/** Metadatos ligeros: es lo único que carga la galería. */
export interface Title {
  id: string
  /** Editable; por defecto, el nombre del archivo sin extensión. */
  titulo: string
  /** Nombre original del archivo: sirve para detectar duplicados aunque se renombre el título. */
  nombreArchivo: string
  numPaginas: number
  estado: Estado
  /** Índice 0-based. */
  ultimaPagina: number
  tags: string[]
  /** Epoch ms. */
  fechaAnadido: number
  fechaUltimaLectura?: number
  tamanoBytes: number
}

/** Miniatura de la primera página (~300 px de ancho). */
export interface Cover {
  titleId: string
  blob: Blob
}

/** Archivo original completo. */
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

/** Lleva `pagina` al rango válido (0-based) de un título con `numPaginas` páginas. */
export function clampPage(pagina: number, numPaginas: number): number {
  return Math.min(Math.max(0, Math.trunc(pagina)), Math.max(0, numPaginas - 1))
}
