<script setup lang="ts">
/**
 * Vertical scroll mode: every page in one column. Only the pages near the
 * screen are loaded; the distant ones are unloaded (the parent decides, using
 * the list emitted in `near`).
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
/** Real aspect ratio (width/height) of the pages already seen: keeps the scroll stable. */
const ratios = reactive(new Map<number, number>())
const nearPages = new Set<number>()
let nearObserver: IntersectionObserver | undefined
let currentObserver: IntersectionObserver | undefined

function scrollToPage(index: number) {
  scroller.value?.children[index]?.scrollIntoView({ block: 'start' })
}
defineExpose({ scrollToPage })

function pageIndex(entry: IntersectionObserverEntry): number {
  return Number((entry.target as HTMLElement).dataset.index)
}

function onLoad(index: number, event: Event) {
  const img = event.target as HTMLImageElement
  if (img.naturalWidth && img.naturalHeight) ratios.set(index, img.naturalWidth / img.naturalHeight)
}

onMounted(() => {
  const root = scroller.value
  if (!root) return
  if (props.initialPage > 0) scrollToPage(props.initialPage)

  nearObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const index = pageIndex(entry)
        if (entry.isIntersecting) nearPages.add(index)
        else nearPages.delete(index)
      }
      emit('near', [...nearPages].sort((a, b) => a - b))
    },
    { root, rootMargin: '150% 0px' },
  )
  // A line halfway down the screen: the page crossing it is the current one.
  currentObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) emit('page', pageIndex(entry))
      }
    },
    { root, rootMargin: '-50% 0px -50% 0px' },
  )
  for (const pageElement of root.children) {
    nearObserver.observe(pageElement)
    currentObserver.observe(pageElement)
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
      v-for="(pageNumber, index) in total"
      :key="index"
      class="vpage"
      :data-index="index"
      :style="{ aspectRatio: String(ratios.get(index) ?? DEFAULT_RATIO) }"
    >
      <img
        v-if="urls.get(index) && !failed.has(index)"
        :src="urls.get(index)"
        :alt="`Página ${pageNumber}`"
        draggable="false"
        @load="onLoad(index, $event)"
        @error="emit('error', index)"
      />
      <span v-else class="ph">{{ failed.has(index) ? 'No se pudo cargar esta página.' : pageNumber }}</span>
    </div>
  </div>
</template>

<style scoped src="../styles/components/ReaderVertical.css"></style>
