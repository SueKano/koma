import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { duplicateKey, runImportQueue, type ImportItem } from '../services/import'
import { useLibraryStore } from './library'

export const useImportStore = defineStore('import', () => {
  const items = ref<ImportItem[]>([])
  const running = ref(false)
  const visible = ref(false)
  /** Selección a la espera de que el usuario decida qué hacer con los duplicados. */
  const pending = ref<{ files: File[]; duplicados: Set<number> } | null>(null)

  const done = computed(() => items.value.filter((i) => i.status !== 'pendiente' && i.status !== 'procesando').length)
  const errors = computed(() => items.value.filter((i) => i.status === 'error').length)

  /** Punto de entrada: recibe los archivos elegidos en el selector. */
  function start(files: File[]) {
    if (running.value || files.length === 0) return
    const library = useLibraryStore()
    const seen = new Set(library.titles.map((t) => duplicateKey(t.nombreArchivo, t.tamanoBytes)))
    const duplicados = new Set<number>()
    files.forEach((f, i) => {
      const key = duplicateKey(f.name, f.size)
      if (seen.has(key)) duplicados.add(i)
      seen.add(key)
    })
    if (duplicados.size > 0) {
      pending.value = { files, duplicados }
    } else {
      void run(files, new Set())
    }
  }

  function resolveDuplicates(action: 'omitir' | 'importar' | 'cancelar') {
    const p = pending.value
    pending.value = null
    if (!p || action === 'cancelar') return
    void run(p.files, action === 'omitir' ? p.duplicados : new Set())
  }

  async function run(files: File[], skip: Set<number>) {
    const library = useLibraryStore()
    items.value = files.map((f, i) => ({ nombre: f.name, status: skip.has(i) ? 'omitido' : 'pendiente' }))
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

  return { items, running, visible, pending, done, errors, start, resolveDuplicates, close }
})
