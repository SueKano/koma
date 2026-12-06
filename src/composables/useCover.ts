import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { useLibraryStore } from '../stores/library'

// Un único IntersectionObserver para todas las tarjetas de la galería.
const callbacks = new WeakMap<Element, () => void>()
let observer: IntersectionObserver | null = null

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        callbacks.get(entry.target)?.()
        stopObserving(entry.target)
      }
    },
    { rootMargin: '600px 0px' },
  )
  return observer
}

function stopObserving(target: Element) {
  callbacks.delete(target)
  observer?.unobserve(target)
}

/**
 * Carga la portada de un título solo cuando su tarjeta se acerca a la
 * pantalla y libera la URL al desmontar.
 */
export function useCover(element: Ref<Element | null>, titleId: () => string) {
  const url = ref<string>()
  const missing = ref(false)
  let alive = true

  onMounted(() => {
    const target = element.value
    if (!target) return
    callbacks.set(target, async () => {
      const blob = await useLibraryStore().getCover(titleId()).catch(() => undefined)
      if (!alive) return
      if (blob) url.value = URL.createObjectURL(blob)
      else missing.value = true
    })
    getObserver().observe(target)
  })

  onBeforeUnmount(() => {
    alive = false
    if (element.value) stopObserving(element.value)
    if (url.value) URL.revokeObjectURL(url.value)
  })

  return { url, missing }
}
