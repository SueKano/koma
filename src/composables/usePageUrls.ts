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

  function load(i: number) {
    if (urls.has(i) || loading.has(i) || failed.has(i)) return
    loading.add(i)
    getBlob(i)
      .then(
        (blob) => {
          if (disposed || !wanted.has(i)) return
          const url = URL.createObjectURL(blob)
          urls.set(i, url)
          // Predecodifica para que el paso de página sea inmediato.
          const img = new Image()
          img.src = url
          img.decode().catch(() => {})
        },
        () => {
          if (!disposed) failed.add(i)
        },
      )
      .finally(() => loading.delete(i))
  }

  /** Mantiene solo estas páginas (la primera de la lista se carga primero). */
  function keep(indices: Iterable<number>) {
    if (disposed) return
    const n = total()
    wanted = new Set([...indices].filter((i) => i >= 0 && i < n))
    for (const [i, url] of urls) {
      if (!wanted.has(i)) {
        URL.revokeObjectURL(url)
        urls.delete(i)
      }
    }
    for (const i of wanted) load(i)
  }

  function markFailed(i: number) {
    failed.add(i)
  }

  function dispose() {
    disposed = true
    for (const url of urls.values()) URL.revokeObjectURL(url)
    urls.clear()
  }

  return { urls, failed, keep, markFailed, dispose }
}

export type PageUrls = ReturnType<typeof usePageUrls>
