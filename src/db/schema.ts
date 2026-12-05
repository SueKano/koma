import Dexie, { type EntityTable } from 'dexie'
import type { Cover, StoredFile, Title } from './types'

/**
 * Los blobs pesados (files) y las miniaturas (covers) viven en tablas aparte
 * de los metadatos (titles), para que listar la biblioteca no los toque.
 */
export class AppDB extends Dexie {
  titles!: EntityTable<Title, 'id'>
  covers!: EntityTable<Cover, 'titleId'>
  files!: EntityTable<StoredFile, 'titleId'>

  // Nombre heredado del proyecto: no cambiarlo o la app abriría una base vacía.
  constructor(name = 'lector-doujins') {
    super(name)
    // Para cambiar el esquema: añadir this.version(2).stores({...}).upgrade(...)
    this.version(1).stores({
      titles: 'id, estado, fechaAnadido, fechaUltimaLectura, *tags',
      covers: 'titleId',
      files: 'titleId',
    })
  }
}
