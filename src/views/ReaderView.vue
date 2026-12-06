<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import ReaderPaged from '../components/ReaderPaged.vue'
import ReaderVertical from '../components/ReaderVertical.vue'
import { useEventListener } from '../composables/useEventListener'
import { usePageUrls } from '../composables/usePageUrls'
import { openCbz, type Cbz } from '../services/cbz'
import { errorMessage } from '../services/import'
import { useLibraryStore } from '../stores/library'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'

const props = defineProps<{ id: string }>()

const router = useRouter()
const library = useLibraryStore()
const settings = useSettingsStore()
const uiStore = useUiStore()

const cbz = shallowRef<Cbz | null>(null)
const loadError = ref('')
const page = ref(0)
const showUi = ref(true)
const showPanel = ref(false)
const slider = ref(1)
const isFullscreen = ref(false)
const verticalReader = ref<InstanceType<typeof ReaderVertical> | null>(null)

const title = computed(() => library.byId(props.id))
const total = computed(() => cbz.value?.pages.length ?? 0)
const paged = computed(() => settings.modo === 'paginado')
const rtl = computed(() => settings.direccion === 'rtl')
/** En la última página de un título que aún no está leído. */
const ofrecerLeido = computed(
  () => total.value > 0 && page.value === total.value - 1 && title.value?.estado !== 'leido',
)

const pages = usePageUrls(
  (index) => cbz.value!.pageBlob(index),
  () => total.value,
)

/** Paginado: página actual + siguiente precargada (+ anterior para volver al instante). */
function loadWindow() {
  if (cbz.value && paged.value) pages.keep([page.value, page.value + 1, page.value - 1])
}

// ── Progreso ──
let saveTimer: ReturnType<typeof setTimeout> | undefined
let dirty = false
function scheduleSave() {
  dirty = true
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flushSave, 400)
}
function flushSave() {
  clearTimeout(saveTimer)
  if (!dirty) return
  dirty = false
  void library.updateProgress(props.id, page.value)
}

async function marcarLeido(auto = false) {
  await library.setEstado(props.id, 'leido')
  uiStore.toast(auto ? 'Terminado: marcado como leído' : 'Marcado como leído')
}
function autoMarcarAlFinal() {
  if (ofrecerLeido.value && settings.autoMarcarLeido) void marcarLeido(true)
}

function onPageChanged() {
  slider.value = page.value + 1
  loadWindow()
  scheduleSave()
  autoMarcarAlFinal()
}

// ── Navegación ──
function goTo(index: number) {
  const target = Math.min(Math.max(0, index), total.value - 1)
  if (target === page.value) return
  page.value = target
  if (!paged.value) verticalReader.value?.scrollToPage(target)
}
function hideUi() {
  showUi.value = false
  showPanel.value = false
}
function next() {
  if (page.value < total.value - 1) {
    hideUi()
    page.value++
  } else {
    showUi.value = true // fin del título: se muestran los controles
  }
}
function prev() {
  if (page.value > 0) {
    hideUi()
    page.value--
  }
}
function toggleUi() {
  if (showUi.value) hideUi()
  else showUi.value = true
}
function back() {
  if (window.history.state?.back) router.back()
  else void router.replace('/')
}

function onKeydown(event: KeyboardEvent) {
  if (!cbz.value || (event.target as HTMLElement).tagName === 'INPUT') return
  if (event.key === 'Escape') back()
  else if (!paged.value) return
  else if (event.key === 'ArrowRight') rtl.value ? prev() : next()
  else if (event.key === 'ArrowLeft') rtl.value ? next() : prev()
  else if (event.key === ' ' || event.key === 'PageDown') next()
  else if (event.key === 'PageUp') prev()
}

// ── Pantalla completa y pantalla encendida ──
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  } catch {
    uiStore.toast('Pantalla completa no disponible')
  }
}
function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
}

let wakeLock: WakeLockSentinel | undefined
async function acquireWakeLock() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen')
  } catch {
    /* no disponible o denegado */
  }
}
function onVisibility() {
  if (document.visibilityState === 'hidden') flushSave()
  else void acquireWakeLock()
}

useEventListener(window, 'keydown', onKeydown)
useEventListener(window, 'pagehide', flushSave)
useEventListener(document, 'visibilitychange', onVisibility)
useEventListener(document, 'fullscreenchange', onFullscreenChange)

onMounted(async () => {
  void acquireWakeLock()

  try {
    await library.load()
    const saved = title.value
    if (!saved) throw new Error('Este título ya no está en la biblioteca.')
    const file = await library.getFile(props.id)
    if (!file) throw new Error('No se encontró el archivo de este título.')
    const opened = await openCbz(file)
    const lastPage = opened.pages.length - 1
    // Retoma donde se dejó; un título ya leído empieza de nuevo.
    const startPage =
      saved.estado === 'leido' && saved.ultimaPagina >= lastPage ? 0 : Math.min(saved.ultimaPagina, lastPage)
    // Abrir cuenta como empezar a leer (sin leer → leyendo, fecha de lectura).
    await library.updateProgress(props.id, startPage)
    page.value = startPage
    slider.value = startPage + 1
    cbz.value = opened
    loadWindow()
    watch(page, onPageChanged)
    watch(paged, loadWindow)
    autoMarcarAlFinal()
  } catch (error) {
    loadError.value = errorMessage(error)
  }
})

onBeforeUnmount(() => {
  flushSave()
  pages.dispose()
  void wakeLock?.release().catch(() => {})
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
})
</script>

<template>
  <div class="reader">
    <div v-if="loadError" class="center">
      <AppIcon name="alert" :size="40" />
      <p>{{ loadError }}</p>
      <button class="btn" @click="back">Volver a la biblioteca</button>
    </div>
    <div v-else-if="!cbz" class="center"><div class="spinner" /></div>

    <template v-else>
      <ReaderPaged
        v-if="paged"
        :url="pages.urls.get(page)"
        :failed="pages.failed.has(page)"
        :rtl="rtl"
        :page="page"
        @next="next"
        @prev="prev"
        @toggle-ui="toggleUi"
        @error="pages.markFailed(page)"
      />
      <ReaderVertical
        v-else
        ref="verticalReader"
        :total="total"
        :urls="pages.urls"
        :failed="pages.failed"
        :initial-page="page"
        @page="page = $event"
        @near="pages.keep($event)"
        @toggle-ui="toggleUi"
        @error="pages.markFailed($event)"
      />

      <button v-if="ofrecerLeido && !settings.autoMarcarLeido" class="finish" :class="{ raised: showUi }" @click="marcarLeido()">
        <AppIcon name="check" :size="18" /> Marcar como leído
      </button>

      <!-- Con los controles ocultos queda siempre a la vista una salida discreta. -->
      <button v-if="!showUi" class="exit" aria-label="Salir de la lectura" @click="back">
        <AppIcon name="back" :size="20" />
      </button>

      <Transition name="fade">
        <header v-if="showUi" class="bar top">
          <button class="icon-btn" aria-label="Volver" @click="back"><AppIcon name="back" /></button>
          <h1>{{ title?.titulo }}</h1>
          <button class="icon-btn" :aria-pressed="isFullscreen" aria-label="Pantalla completa" @click="toggleFullscreen">
            <AppIcon name="fullscreen" />
          </button>
          <button class="icon-btn" :aria-expanded="showPanel" aria-label="Opciones de lectura" @click="showPanel = !showPanel">
            <AppIcon name="sliders" />
          </button>
        </header>
      </Transition>

      <Transition name="fade">
        <section v-if="showUi && showPanel" class="panel">
          <p class="label">Modo</p>
          <div class="segmented">
            <button :class="{ on: settings.modo === 'paginado' }" @click="settings.modo = 'paginado'">Paginado</button>
            <button :class="{ on: settings.modo === 'vertical' }" @click="settings.modo = 'vertical'">Scroll vertical</button>
          </div>
          <template v-if="paged">
            <p class="label">Dirección</p>
            <div class="segmented">
              <button :class="{ on: settings.direccion === 'ltr' }" @click="settings.direccion = 'ltr'">Izq. → der.</button>
              <button :class="{ on: settings.direccion === 'rtl' }" @click="settings.direccion = 'rtl'">Der. → izq.</button>
            </div>
          </template>
          <label class="check">
            Marcar como leído al final
            <input v-model="settings.autoMarcarLeido" class="switch" type="checkbox" />
          </label>
        </section>
      </Transition>

      <Transition name="fade">
        <footer v-if="showUi" class="bar bottom">
          <span class="count">{{ slider }} / {{ total }}</span>
          <input
            v-model.number="slider"
            type="range"
            min="1"
            :max="total"
            :dir="paged && rtl ? 'rtl' : 'ltr'"
            :disabled="total < 2"
            aria-label="Ir a página"
            @change="goTo(slider - 1)"
          />
        </footer>
      </Transition>
    </template>
  </div>
</template>

<style scoped src="../styles/views/ReaderView.css"></style>
