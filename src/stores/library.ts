import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { repo, type Estado, type Title } from '../db'

export type Orden = 'anadido' | 'lectura' | 'titulo'

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

/** Minúsculas y sin acentos, para que la búsqueda sea tolerante. */
function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function progreso(t: Title): number {
  if (t.estado === 'leido') return 100
  if (t.numPaginas <= 0) return 0
  return Math.min(100, Math.round(((t.ultimaPagina + 1) / t.numPaginas) * 100))
}

export const useLibraryStore = defineStore('library', () => {
  // shallowRef: con cientos de títulos no hace falta reactividad profunda.
  const titles = shallowRef<Title[]>([])
  const loaded = ref(false)

  const busqueda = ref('')
  const filtroEstado = ref<Estado | 'todos'>('todos')
  const filtroTag = ref('')
  const orden = ref<Orden>('anadido')

  let loading: Promise<void> | null = null
  function load(force = false): Promise<void> {
    if (force) loading = null
    loading ??= repo.getAll().then((all) => {
      titles.value = all
      loaded.value = true
    })
    return loading
  }

  function byId(id: string): Title | undefined {
    return titles.value.find((t) => t.id === id)
  }

  function upsert(title: Title | undefined) {
    if (!title) return
    const i = titles.value.findIndex((t) => t.id === title.id)
    const next = titles.value.slice()
    if (i >= 0) next[i] = title
    else next.push(title)
    titles.value = next
  }

  const allTags = computed(() => {
    const set = new Set<string>()
    for (const t of titles.value) for (const tag of t.tags) set.add(tag)
    return [...set].sort(collator.compare)
  })

  const counts = computed(() => {
    const c: Record<Estado, number> = { sin_leer: 0, leyendo: 0, leido: 0 }
    for (const t of titles.value) c[t.estado]++
    return c
  })

  const visibles = computed(() => {
    const q = fold(busqueda.value.trim())
    const estado = filtroEstado.value
    const tag = filtroTag.value
    const list = titles.value.filter(
      (t) =>
        (estado === 'todos' || t.estado === estado) &&
        (!tag || t.tags.includes(tag)) &&
        (!q || fold(t.titulo).includes(q)),
    )
    switch (orden.value) {
      case 'titulo':
        return list.sort((a, b) => collator.compare(a.titulo, b.titulo))
      case 'lectura':
        return list.sort(
          (a, b) => (b.fechaUltimaLectura ?? 0) - (a.fechaUltimaLectura ?? 0) || b.fechaAnadido - a.fechaAnadido,
        )
      default:
        return list.sort((a, b) => b.fechaAnadido - a.fechaAnadido)
    }
  })

  /** El último título en estado «leyendo». */
  const continuar = computed(() => {
    let best: Title | undefined
    for (const t of titles.value) {
      if (t.estado !== 'leyendo') continue
      if (!best || (t.fechaUltimaLectura ?? 0) > (best.fechaUltimaLectura ?? 0)) best = t
    }
    return best
  })

  async function updateProgress(id: string, pagina: number) {
    upsert(await repo.updateProgress(id, pagina))
  }
  async function setEstado(id: string, estado: Estado) {
    upsert(await repo.setEstado(id, estado))
  }
  async function rename(id: string, titulo: string) {
    if (titulo.trim()) upsert(await repo.rename(id, titulo))
  }
  async function setTags(id: string, tags: string[]) {
    upsert(await repo.setTags(id, tags))
    if (filtroTag.value && !allTags.value.includes(filtroTag.value)) filtroTag.value = ''
  }
  async function remove(id: string) {
    await repo.remove(id)
    titles.value = titles.value.filter((t) => t.id !== id)
    if (filtroTag.value && !allTags.value.includes(filtroTag.value)) filtroTag.value = ''
  }

  const getCover = (id: string) => repo.getCover(id)
  const getFile = (id: string) => repo.getFile(id)

  return {
    titles, loaded, busqueda, filtroEstado, filtroTag, orden,
    allTags, counts, visibles, continuar,
    load, byId, upsert, updateProgress, setEstado, rename, setTags, remove, getCover, getFile,
  }
})
