import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { useLibraryStore } from '../stores/library'

// Un único IntersectionObserver para todas las tarjetas de la galería.
const callbacks = new WeakMap<Element, () => void>()
let observer: IntersectionObserver | null = null

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        callbacks.get(e.target)?.()
        callbacks.delete(e.target)
        observer!.unobserve(e.target)
      }
    },
    { rootMargin: '600px 0px' },
  )
  return observer
}

/**
 * Carga la portada de un título solo cuando su tarjeta se acerca a la
 * pantalla y libera la URL al desmontar.
 */
export function useCover(el: Ref<Element | null>, titleId: () => string) {
  const url = ref<string>()
  const missing = ref(false)
  let alive = true

  onMounted(() => {
    const target = el.value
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
    if (el.value) {
      callbacks.delete(el.value)
      observer?.unobserve(el.value)
    }
    if (url.value) URL.revokeObjectURL(url.value)
  })

  return { url, missing }
}
