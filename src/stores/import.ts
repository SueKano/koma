import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  duplicateKey,
  expandBundles,
  runImportQueue,
  type ImportItem,
  type ImportSource,
  type ImportStatus,
} from '../services/import'
import { useLibraryStore } from './library'

export const useImportStore = defineStore('import', () => {
  const items = ref<ImportItem[]>([])
  const running = ref(false)
  const visible = ref(false)
  /** Selection waiting for the user to decide what to do with the duplicates. */
  const pending = ref<{ sources: ImportSource[]; duplicados: Set<number> } | null>(null)

  const counts = computed(() => {
    const tally: Record<ImportStatus, number> = { pendiente: 0, procesando: 0, ok: 0, error: 0, omitido: 0 }
    for (const item of items.value) tally[item.status]++
    return tally
  })
  const done = computed(() => items.value.length - counts.value.pendiente - counts.value.procesando)

  /** Entry point: receives the files picked in the file chooser. */
  async function start(files: File[]) {
    if (running.value || files.length === 0) return
    running.value = true
    let sources: ImportSource[]
    try {
      sources = await expandBundles(files)
    } finally {
      running.value = false
    }

    const library = useLibraryStore()
    const seen = new Set(library.titles.map((title) => duplicateKey(title.nombreArchivo, title.tamanoBytes)))
    const duplicados = new Set<number>()
    sources.forEach((source, index) => {
      const key = duplicateKey(source.name, source.size)
      if (seen.has(key)) duplicados.add(index)
      seen.add(key)
    })
    if (duplicados.size > 0) {
      pending.value = { sources, duplicados }
    } else {
      void run(sources, new Set())
    }
  }

  function resolveDuplicates(action: 'omitir' | 'importar' | 'cancelar') {
    const selection = pending.value
    pending.value = null
    if (!selection || action === 'cancelar') return
    void run(selection.sources, action === 'omitir' ? selection.duplicados : new Set())
  }

  async function run(sources: ImportSource[], skip: Set<number>) {
    const library = useLibraryStore()
    items.value = sources.map((source, index) => ({ nombre: source.name, status: skip.has(index) ? 'omitido' : 'pendiente' }))
    running.value = true
    visible.value = true
    try {
      await library.load()
      await runImportQueue(sources, items.value, (title) => library.upsert(title))
    } finally {
      running.value = false
    }
  }

  function close() {
    if (!running.value) {
      visible.value = false
      items.value = []
    }
  }

  return { items, running, visible, pending, counts, done, start, resolveDuplicates, close }
})
