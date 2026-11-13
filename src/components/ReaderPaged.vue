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
const tx = ref(0)
const ty = ref(0)
const dragX = ref(0)
const animating = ref(false)

const pointers = new Map<number, { x: number; y: number }>()
let startX = 0
let startY = 0
let startT = 0
let moved = false
let multi = false
let pinchDist = 0
let pinchScale = 1
let lastTapT = 0
let lastTapX = 0
let lastTapY = 0
let tapTimer: ReturnType<typeof setTimeout> | undefined

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function resetZoom(animate = false) {
  animating.value = animate
  scale.value = 1
  tx.value = 0
  ty.value = 0
  dragX.value = 0
}

watch(
  () => props.page,
  () => resetZoom(),
)

function clampPan() {
  const el = stage.value
  if (!el) return
  const mx = (el.clientWidth * (scale.value - 1)) / 2
  const my = (el.clientHeight * (scale.value - 1)) / 2
  tx.value = clamp(tx.value, -mx, mx)
  ty.value = clamp(ty.value, -my, my)
}

/** Cambia el zoom manteniendo fijo el punto (clientX, clientY). */
function zoomAt(newScale: number, clientX: number, clientY: number) {
  const el = stage.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const cx = clientX - r.left - r.width / 2
  const cy = clientY - r.top - r.height / 2
  const s = clamp(newScale, 1, MAX_SCALE)
  const k = s / scale.value
  tx.value = cx - (cx - tx.value) * k
  ty.value = cy - (cy - ty.value) * k
  scale.value = s
  clampPan()
}

function pinchInfo() {
  const [a, b] = [...pointers.values()]
  return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function onDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  stage.value?.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  animating.value = false
  if (pointers.size === 1) {
    startX = e.clientX
    startY = e.clientY
    startT = performance.now()
    moved = false
    multi = false
  } else if (pointers.size === 2) {
    multi = true
    dragX.value = 0
    pinchDist = pinchInfo().dist || 1
    pinchScale = scale.value
  }
}

function onMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (pointers.size === 2) {
    const p = pinchInfo()
    zoomAt(pinchScale * (p.dist / pinchDist), p.x, p.y)
    return
  }
  if (multi) return // queda un dedo tras un pinch: no es ni swipe ni toque

  const dx = e.clientX - startX
  const dy = e.clientY - startY
  if (Math.hypot(dx, dy) > 10) moved = true
  if (scale.value > 1) {
    tx.value += e.clientX - prev.x
    ty.value += e.clientY - prev.y
    clampPan()
  } else if (moved && Math.abs(dx) > Math.abs(dy)) {
    dragX.value = dx
  }
}

function onUp(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return
  if (pointers.size > 0) return

  if (multi) {
    multi = false
    if (scale.value < 1.08) resetZoom(true)
    return
  }

  const dx = e.clientX - startX
  const dy = e.clientY - startY
  const quick = performance.now() - startT < 500
  animating.value = true
  dragX.value = 0

  if (e.type === 'pointercancel') return
  if (!moved && quick) {
    tap(e.clientX, e.clientY)
  } else if (scale.value === 1 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    // Como pasar una hoja: en LTR se arrastra hacia la izquierda para avanzar.
    const forward = props.rtl ? dx > 0 : dx < 0
    if (forward) emit('next')
    else emit('prev')
  }
}

function tap(x: number, y: number) {
  const el = stage.value
  if (!el) return
  const now = performance.now()
  const isDouble = now - lastTapT < DOUBLE_TAP_MS && Math.hypot(x - lastTapX, y - lastTapY) < 40
  if (isDouble) {
    clearTimeout(tapTimer)
    lastTapT = 0
    animating.value = true
    if (scale.value > 1) resetZoom(true)
    else zoomAt(2.5, x, y)
    return
  }

  const r = el.getBoundingClientRect()
  const rel = (x - r.left) / r.width
  const side = rel < 0.3 ? 'left' : rel > 0.7 ? 'right' : 'center'
  if (side !== 'center' && scale.value === 1) {
    // Los laterales responden al instante (sin esperar un posible doble toque).
    lastTapT = 0
    if ((side === 'right') !== props.rtl) emit('next')
    else emit('prev')
    return
  }
  lastTapT = now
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
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @contextmenu.prevent
  >
    <div
      class="canvas"
      :class="{ animating }"
      :style="{ transform: `translate3d(${tx + dragX}px, ${ty}px, 0) scale(${scale})` }"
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

<style scoped>
.stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.canvas {
  width: 100%;
  height: 100%;
  will-change: transform;
}
.canvas.animating {
  transition: transform 0.18s ease-out;
}
img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  pointer-events: none;
  -webkit-touch-callout: none;
}
.msg,
.wait {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--muted);
  pointer-events: none;
}
.wait {
  /* Evita el parpadeo del spinner cuando la página llega enseguida. */
  animation: appear 0.2s 0.25s both;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
</style>
