import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { duplicateKey, runImportQueue, type ImportItem, type ImportStatus } from '../services/import'
import { useLibraryStore } from './library'

export const useImportStore = defineStore('import', () => {
  const items = ref<ImportItem[]>([])
  const running = ref(false)
  const visible = ref(false)
  /** Selección a la espera de que el usuario decida qué hacer con los duplicados. */
  const pending = ref<{ files: File[]; duplicados: Set<number> } | null>(null)

  const counts = computed(() => {
    const tally: Record<ImportStatus, number> = { pendiente: 0, procesando: 0, ok: 0, error: 0, omitido: 0 }
    for (const item of items.value) tally[item.status]++
    return tally
  })
  const done = computed(() => items.value.length - counts.value.pendiente - counts.value.procesando)

  /** Punto de entrada: recibe los archivos elegidos en el selector. */
  function start(files: File[]) {
    if (running.value || files.length === 0) return
    const library = useLibraryStore()
    const seen = new Set(library.titles.map((title) => duplicateKey(title.nombreArchivo, title.tamanoBytes)))
    const duplicados = new Set<number>()
    files.forEach((file, index) => {
      const key = duplicateKey(file.name, file.size)
      if (seen.has(key)) duplicados.add(index)
      seen.add(key)
    })
    if (duplicados.size > 0) {
      pending.value = { files, duplicados }
    } else {
      void run(files, new Set())
    }
  }

  function resolveDuplicates(action: 'omitir' | 'importar' | 'cancelar') {
    const selection = pending.value
    pending.value = null
    if (!selection || action === 'cancelar') return
    void run(selection.files, action === 'omitir' ? selection.duplicados : new Set())
  }

  async function run(files: File[], skip: Set<number>) {
    const library = useLibraryStore()
    items.value = files.map((file, index) => ({ nombre: file.name, status: skip.has(index) ? 'omitido' : 'pendiente' }))
    running.value = true
    visible.value = true
    try {
      await library.load()
      await runImportQueue(files, items.value, (title) => library.upsert(title))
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
