import { DexieLibraryRepository, type LibraryRepository } from './repository'

export * from './types'
export { normalizeTags, type LibraryRepository } from './repository'

/** Single repository instance used by the whole app. */
export const repo: LibraryRepository = new DexieLibraryRepository()
