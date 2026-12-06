import { reactive } from 'vue'

/**
 * Ventana de páginas cargadas del lector. Solo mantiene vivas las URLs de las
 * páginas pedidas con `keep`; el resto se revocan para liberar memoria.
 */
export function usePageUrls(getBlob: (index: number) => Promise<Blob>, total: () => number) {
  const urls = reactive(new Map<number, string>())
  const failed = reactive(new Set<number>())
  const loading = new Set<number>()
  let wanted = new Set<number>()
  let disposed = false

  function load(index: number) {
    if (urls.has(index) || loading.has(index) || failed.has(index)) return
    loading.add(index)
    getBlob(index)
      .then(
        (blob) => {
          if (disposed || !wanted.has(index)) return
          const url = URL.createObjectURL(blob)
          urls.set(index, url)
          // Predecodifica para que el paso de página sea inmediato.
          const img = new Image()
          img.src = url
          img.decode().catch(() => {})
        },
        () => {
          if (!disposed) failed.add(index)
        },
      )
      .finally(() => loading.delete(index))
  }

  /** Mantiene solo estas páginas (la primera de la lista se carga primero). */
  function keep(indices: number[]) {
    if (disposed) return
    const pageCount = total()
    wanted = new Set(indices.filter((index) => index >= 0 && index < pageCount))
    for (const [index, url] of urls) {
      if (!wanted.has(index)) {
        URL.revokeObjectURL(url)
        urls.delete(index)
      }
    }
    for (const index of wanted) load(index)
  }

  function markFailed(index: number) {
    failed.add(index)
  }

  function dispose() {
    disposed = true
    for (const url of urls.values()) URL.revokeObjectURL(url)
    urls.clear()
  }

  return { urls, failed, keep, markFailed, dispose }
}

export type PageUrls = ReturnType<typeof usePageUrls>
