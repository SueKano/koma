import { AppDB } from './schema'
import { clampPage, type Estado, type Title } from './types'

/**
 * Single point of access to the data. The UI and the services depend on this
 * interface, not on Dexie, so the storage can be swapped later.
 */
export interface LibraryRepository {
  getAll(): Promise<Title[]>
  get(id: string): Promise<Title | undefined>
  getCover(id: string): Promise<Blob | undefined>
  getFile(id: string): Promise<Blob | undefined>
  /** Inserts (or replaces) a title with its file and, if there is one, its cover. */
  add(title: Title, file: Blob, cover?: Blob): Promise<void>
  /** Changes metadata and returns the updated title. */
  update(id: string, changes: Partial<Omit<Title, 'id'>>): Promise<Title | undefined>
  /** Saves the current page; an unread title moves to 'leyendo' (reading). */
  updateProgress(id: string, pagina: number): Promise<Title | undefined>
  setEstado(id: string, estado: Estado): Promise<Title | undefined>
  rename(id: string, titulo: string): Promise<Title | undefined>
  setTags(id: string, tags: string[]): Promise<Title | undefined>
  remove(id: string): Promise<void>
  clear(): Promise<void>
}

export function normalizeTags(tags: string[]): string[] {
  const normalized = new Set<string>()
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase()
    if (tag) normalized.add(tag)
  }
  return [...normalized]
}

/** Plain copy of the metadata: IndexedDB cannot clone Vue's reactive proxies. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export class DexieLibraryRepository implements LibraryRepository {
  constructor(private readonly db: AppDB = new AppDB()) {}

  getAll() {
    return this.db.titles.toArray()
  }

  get(id: string) {
    return this.db.titles.get(id)
  }

  async getCover(id: string) {
    return (await this.db.covers.get(id))?.blob
  }

  async getFile(id: string) {
    return (await this.db.files.get(id))?.blob
  }

  async add(title: Title, file: Blob, cover?: Blob) {
    const { titles, files, covers } = this.db
    await this.db.transaction('rw', titles, files, covers, async () => {
      await files.put({ titleId: title.id, blob: file })
      if (cover) await covers.put({ titleId: title.id, blob: cover })
      else await covers.delete(title.id)
      await titles.put(plain(title))
    })
  }

  async update(id: string, changes: Partial<Omit<Title, 'id'>>) {
    return this.db.transaction('rw', this.db.titles, async () => {
      await this.db.titles.update(id, plain(changes))
      return this.db.titles.get(id)
    })
  }

  async updateProgress(id: string, pagina: number) {
    return this.db.transaction('rw', this.db.titles, async () => {
      const title = await this.db.titles.get(id)
      if (!title) return undefined
      title.ultimaPagina = clampPage(pagina, title.numPaginas)
      title.fechaUltimaLectura = Date.now()
      if (title.estado === 'sin_leer') title.estado = 'leyendo'
      await this.db.titles.put(title)
      return title
    })
  }

  setEstado(id: string, estado: Estado) {
    // Going back to 'sin_leer' (unread) resets the progress.
    return this.update(id, estado === 'sin_leer' ? { estado, ultimaPagina: 0 } : { estado })
  }

  rename(id: string, titulo: string) {
    return this.update(id, { titulo: titulo.trim() })
  }

  setTags(id: string, tags: string[]) {
    return this.update(id, { tags: normalizeTags(tags) })
  }

  async remove(id: string) {
    const { titles, files, covers } = this.db
    await this.db.transaction('rw', titles, files, covers, async () => {
      await titles.delete(id)
      await files.delete(id)
      await covers.delete(id)
    })
  }

  async clear() {
    const { titles, files, covers } = this.db
    await this.db.transaction('rw', titles, files, covers, async () => {
      await Promise.all([titles.clear(), files.clear(), covers.clear()])
    })
  }
}
