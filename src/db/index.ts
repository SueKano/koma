import { DexieLibraryRepository, type LibraryRepository } from './repository'

export * from './types'
export { normalizeTags, type LibraryRepository } from './repository'

/** Instancia única del repositorio usada por toda la app. */
export const repo: LibraryRepository = new DexieLibraryRepository()
