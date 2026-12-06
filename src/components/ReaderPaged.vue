<script setup lang="ts">
/**
 * Modo paginado: una página a pantalla completa con toques laterales, swipe,
 * pinch-zoom y doble toque. Los gestos se gestionan con Pointer Events para
 * que el navegador no haga zoom por su cuenta (touch-action: none).
 */
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ url?: string; failed: boolean; rtl: boolean; page: number }>()
const emit = defineEmits<{ prev: []; next: []; toggleUi: []; error: [] }>()

const MAX_SCALE = 5
const DOUBLE_TAP_MS = 280

const stage = ref<HTMLElement | null>(null)
const scale = ref(1)
const panX = ref(0)
const panY = ref(0)
const dragX = ref(0)
const animating = ref(false)

const pointers = new Map<number, { x: number; y: number }>()
let startX = 0
let startY = 0
let startTime = 0
let moved = false
let pinched = false
let pinchStartDistance = 0
let pinchStartScale = 1
let lastTapTime = 0
let lastTapX = 0
let lastTapY = 0
let tapTimer: ReturnType<typeof setTimeout> | undefined

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function resetZoom(animate = false) {
  animating.value = animate
  scale.value = 1
  panX.value = 0
  panY.value = 0
  dragX.value = 0
}

watch(
  () => props.page,
  () => resetZoom(),
)

function clampPan() {
  const stageElement = stage.value
  if (!stageElement) return
  const maxX = (stageElement.clientWidth * (scale.value - 1)) / 2
  const maxY = (stageElement.clientHeight * (scale.value - 1)) / 2
  panX.value = clamp(panX.value, -maxX, maxX)
  panY.value = clamp(panY.value, -maxY, maxY)
}

/** Cambia el zoom manteniendo fijo el punto (clientX, clientY). */
function zoomAt(newScale: number, clientX: number, clientY: number) {
  const stageElement = stage.value
  if (!stageElement) return
  const rect = stageElement.getBoundingClientRect()
  // Punto fijo relativo al centro del escenario.
  const fixedX = clientX - rect.left - rect.width / 2
  const fixedY = clientY - rect.top - rect.height / 2
  const nextScale = clamp(newScale, 1, MAX_SCALE)
  const ratio = nextScale / scale.value
  panX.value = fixedX - (fixedX - panX.value) * ratio
  panY.value = fixedY - (fixedY - panY.value) * ratio
  scale.value = nextScale
  clampPan()
}

function pinchInfo() {
  const [first, second] = [...pointers.values()]
  return {
    distance: Math.hypot(first.x - second.x, first.y - second.y),
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  }
}

/** El borde derecho avanza en LTR y retrocede en RTL. */
function turnFromEdge(edge: 'left' | 'right') {
  if ((edge === 'right') !== props.rtl) emit('next')
  else emit('prev')
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  stage.value?.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  animating.value = false
  if (pointers.size === 1) {
    startX = event.clientX
    startY = event.clientY
    startTime = performance.now()
    moved = false
    pinched = false
  } else if (pointers.size === 2) {
    pinched = true
    dragX.value = 0
    pinchStartDistance = pinchInfo().distance || 1
    pinchStartScale = scale.value
  }
}

function onPointerMove(event: PointerEvent) {
  const previous = pointers.get(event.pointerId)
  if (!previous) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })

  if (pointers.size === 2) {
    const pinch = pinchInfo()
    zoomAt(pinchStartScale * (pinch.distance / pinchStartDistance), pinch.x, pinch.y)
    return
  }
  if (pinched) return // queda un dedo tras un pinch: no es ni swipe ni toque

  const deltaX = event.clientX - startX
  const deltaY = event.clientY - startY
  if (Math.hypot(deltaX, deltaY) > 10) moved = true
  if (scale.value > 1) {
    panX.value += event.clientX - previous.x
    panY.value += event.clientY - previous.y
    clampPan()
  } else if (moved && Math.abs(deltaX) > Math.abs(deltaY)) {
    dragX.value = deltaX
  }
}

function onPointerUp(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return
  if (pointers.size > 0) return

  if (pinched) {
    pinched = false
    if (scale.value < 1.08) resetZoom(true)
    return
  }

  const deltaX = event.clientX - startX
  const deltaY = event.clientY - startY
  const quick = performance.now() - startTime < 500
  animating.value = true
  dragX.value = 0

  if (event.type === 'pointercancel') return
  if (!moved && quick) {
    tap(event.clientX, event.clientY)
  } else if (scale.value === 1 && Math.abs(deltaX) > 56 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
    // Como pasar una hoja: en LTR se arrastra hacia la izquierda para avanzar.
    turnFromEdge(deltaX < 0 ? 'right' : 'left')
  }
}

function tap(x: number, y: number) {
  const stageElement = stage.value
  if (!stageElement) return
  const now = performance.now()
  const isDouble = now - lastTapTime < DOUBLE_TAP_MS && Math.hypot(x - lastTapX, y - lastTapY) < 40
  if (isDouble) {
    clearTimeout(tapTimer)
    lastTapTime = 0
    animating.value = true
    if (scale.value > 1) resetZoom(true)
    else zoomAt(2.5, x, y)
    return
  }

  const rect = stageElement.getBoundingClientRect()
  const relativeX = (x - rect.left) / rect.width
  const side = relativeX < 0.3 ? 'left' : relativeX > 0.7 ? 'right' : 'center'
  if (side !== 'center' && scale.value === 1) {
    // Los laterales responden al instante (sin esperar un posible doble toque).
    lastTapTime = 0
    turnFromEdge(side)
    return
  }
  lastTapTime = now
  lastTapX = x
  lastTapY = y
  clearTimeout(tapTimer)
  tapTimer = setTimeout(() => emit('toggleUi'), DOUBLE_TAP_MS)
}

onBeforeUnmount(() => clearTimeout(tapTimer))
</script>

<template>
  <div
    ref="stage"
    class="stage"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @contextmenu.prevent
  >
    <div
      class="canvas"
      :class="{ animating }"
      :style="{ transform: `translate3d(${panX + dragX}px, ${panY}px, 0) scale(${scale})` }"
    >
      <img
        v-if="url && !failed"
        :key="url"
        :src="url"
        :alt="`Página ${page + 1}`"
        draggable="false"
        @error="emit('error')"
      />
    </div>
    <p v-if="failed" class="msg">No se pudo cargar esta página.</p>
    <div v-else-if="!url" class="wait"><div class="spinner" /></div>
  </div>
</template>

<style scoped src="../styles/components/ReaderPaged.css"></style>
