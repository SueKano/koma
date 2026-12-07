import Dexie, { type EntityTable } from 'dexie'
import type { Cover, StoredFile, Title } from './types'

/**
 * The heavy blobs (files) and the thumbnails (covers) live in tables apart
 * from the metadata (titles), so listing the library never touches them.
 */
export class AppDB extends Dexie {
  titles!: EntityTable<Title, 'id'>
  covers!: EntityTable<Cover, 'titleId'>
  files!: EntityTable<StoredFile, 'titleId'>

  // Legacy name from the project: changing it would make the app open an empty database.
  constructor(name = 'lector-doujins') {
    super(name)
    // To change the schema: add this.version(2).stores({...}).upgrade(...)
    this.version(1).stores({
      titles: 'id, estado, fechaAnadido, fechaUltimaLectura, *tags',
      covers: 'titleId',
      files: 'titleId',
    })
  }
}
