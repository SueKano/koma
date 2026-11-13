<script setup lang="ts">
/**
 * Modo scroll vertical: todas las páginas en columna. Solo se cargan las
 * cercanas a la pantalla; las lejanas se descargan (lo decide el padre con
 * la lista que se emite en `near`).
 */
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'

const props = defineProps<{
  total: number
  urls: Map<number, string>
  failed: Set<number>
  initialPage: number
}>()
const emit = defineEmits<{ page: [index: number]; near: [indices: number[]]; toggleUi: []; error: [index: number] }>()

const DEFAULT_RATIO = 0.7
const scroller = ref<HTMLElement | null>(null)
/** Proporción real (ancho/alto) de las páginas ya vistas: mantiene estable el scroll. */
const ratios = reactive(new Map<number, number>())
const near = new Set<number>()
let nearObserver: IntersectionObserver | undefined
let currentObserver: IntersectionObserver | undefined

function pageEl(i: number): HTMLElement | undefined {
  return scroller.value?.children[i] as HTMLElement | undefined
}

function scrollToPage(i: number) {
  pageEl(i)?.scrollIntoView({ block: 'start' })
}
defineExpose({ scrollToPage })

function onLoad(i: number, e: Event) {
  const img = e.target as HTMLImageElement
  if (img.naturalWidth && img.naturalHeight) ratios.set(i, img.naturalWidth / img.naturalHeight)
}

onMounted(() => {
  const root = scroller.value
  if (!root) return
  if (props.initialPage > 0) scrollToPage(props.initialPage)

  nearObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const i = Number((e.target as HTMLElement).dataset.index)
        if (e.isIntersecting) near.add(i)
        else near.delete(i)
      }
      emit('near', [...near].sort((a, b) => a - b))
    },
    { root, rootMargin: '150% 0px' },
  )
  // Una línea a media pantalla: la página que la cruza es la actual.
  currentObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) emit('page', Number((e.target as HTMLElement).dataset.index))
      }
    },
    { root, rootMargin: '-50% 0px -50% 0px' },
  )
  for (const el of root.children) {
    nearObserver.observe(el)
    currentObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  nearObserver?.disconnect()
  currentObserver?.disconnect()
})
</script>

<template>
  <div ref="scroller" class="scroller" @click="emit('toggleUi')">
    <div
      v-for="n in total"
      :key="n"
      class="vpage"
      :data-index="n - 1"
      :style="{ aspectRatio: String(ratios.get(n - 1) ?? DEFAULT_RATIO) }"
    >
      <img
        v-if="urls.get(n - 1) && !failed.has(n - 1)"
        :src="urls.get(n - 1)"
        :alt="`Página ${n}`"
        draggable="false"
        @load="onLoad(n - 1, $event)"
        @error="emit('error', n - 1)"
      />
      <span v-else class="ph">{{ failed.has(n - 1) ? 'No se pudo cargar esta página.' : n }}</span>
    </div>
  </div>
</template>

<style scoped>
.scroller {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  -webkit-user-select: none;
  user-select: none;
}
.vpage {
  position: relative;
  width: min(100%, 900px);
  margin: 0 auto;
}
.vpage img {
  width: 100%;
  height: 100%;
  display: block;
  -webkit-touch-callout: none;
}
.ph {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #555;
  font-size: 14px;
}
</style>
