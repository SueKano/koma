import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { repo, type Estado, type Title } from '../db'

export type Orden = 'anadido' | 'lectura' | 'titulo'

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

/** Lowercase and without accents, so the search is forgiving. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function progreso(title: Title): number {
  if (title.estado === 'leido') return 100
  if (title.numPaginas <= 0) return 0
  return Math.min(100, Math.round(((title.ultimaPagina + 1) / title.numPaginas) * 100))
}

export const useLibraryStore = defineStore('library', () => {
  // shallowRef: hundreds of titles do not need deep reactivity.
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
    return titles.value.find((title) => title.id === id)
  }

  function upsert(title: Title | undefined) {
    if (!title) return
    const index = titles.value.findIndex((existing) => existing.id === title.id)
    const next = titles.value.slice()
    if (index >= 0) next[index] = title
    else next.push(title)
    titles.value = next
  }

  const allTags = computed(() => {
    const tags = new Set<string>()
    for (const title of titles.value) for (const tag of title.tags) tags.add(tag)
    return [...tags].sort(collator.compare)
  })

  const visibles = computed(() => {
    const query = fold(busqueda.value.trim())
    const estado = filtroEstado.value
    const tag = filtroTag.value
    const list = titles.value.filter(
      (title) =>
        (estado === 'todos' || title.estado === estado) &&
        (!tag || title.tags.includes(tag)) &&
        (!query || fold(title.titulo).includes(query)),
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

  /** The latest title with status 'leyendo' (reading). */
  const continuar = computed(() => {
    let best: Title | undefined
    for (const title of titles.value) {
      if (title.estado !== 'leyendo') continue
      if (!best || (title.fechaUltimaLectura ?? 0) > (best.fechaUltimaLectura ?? 0)) best = title
    }
    return best
  })

  /** Drops the tag filter once no title has that tag any more. */
  function dropStaleTagFilter() {
    if (filtroTag.value && !allTags.value.includes(filtroTag.value)) filtroTag.value = ''
  }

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
    dropStaleTagFilter()
  }
  async function remove(id: string) {
    await repo.remove(id)
    titles.value = titles.value.filter((title) => title.id !== id)
    dropStaleTagFilter()
  }

  const getCover = (id: string) => repo.getCover(id)
  const getFile = (id: string) => repo.getFile(id)

  return {
    titles, loaded, busqueda, filtroEstado, filtroTag, orden,
    allTags, visibles, continuar,
    load, byId, upsert, updateProgress, setEstado, rename, setTags, remove, getCover, getFile,
  }
})
