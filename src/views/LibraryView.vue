<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import BottomSheet from '../components/BottomSheet.vue'
import CoverThumb from '../components/CoverThumb.vue'
import TitleActions from '../components/TitleActions.vue'
import TitleCard from '../components/TitleCard.vue'
import { ESTADO_LABEL, type Estado } from '../db'
import { canInstall, promptInstall } from '../pwa/install'
import { useImportStore } from '../stores/import'
import { progreso, useLibraryStore, type Orden } from '../stores/library'
import { useSettingsStore } from '../stores/settings'

const router = useRouter()
const library = useLibraryStore()
const imp = useImportStore()
const settings = useSettingsStore()

const fileInput = ref<HTMLInputElement | null>(null)
const menuId = ref<string | null>(null)
const menuTitle = computed(() => (menuId.value ? library.byId(menuId.value) : undefined))

const filtros: { value: Estado | 'todos'; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'sin_leer', label: ESTADO_LABEL.sin_leer },
  { value: 'leyendo', label: ESTADO_LABEL.leyendo },
  { value: 'leido', label: 'Leídos' },
]
const ordenes: { value: Orden; label: string }[] = [
  { value: 'anadido', label: 'Añadidos recientemente' },
  { value: 'lectura', label: 'Última lectura' },
  { value: 'titulo', label: 'Título (A–Z)' },
]
const showOpciones = ref(false)
/** Hay un orden o un tag distinto del valor por defecto. */
const opcionesActivas = computed(() => library.orden !== 'anadido' || !!library.filtroTag)

const continuar = computed(() => library.continuar)
onMounted(() => library.load())

function pickFiles() {
  fileInput.value?.click()
}
function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = '' // permite volver a elegir los mismos archivos
  imp.start(files)
}
function open(id: string) {
  void router.push({ name: 'reader', params: { id } })
}
function limpiarFiltros() {
  library.busqueda = ''
  library.filtroEstado = 'todos'
  library.filtroTag = ''
  library.orden = 'anadido'
}
</script>

<template>
  <main class="library">
    <header class="topbar">
      <h1>Biblioteca</h1>
      <div class="tools">
        <button class="round" aria-label="Importar archivos" :disabled="imp.running" @click="pickFiles">
          <AppIcon name="plus" :size="20" />
        </button>
        <RouterLink class="round" to="/ajustes" aria-label="Ajustes"><AppIcon name="settings" :size="20" /></RouterLink>
      </div>
    </header>

    <template v-if="library.titles.length">
      <div class="search-row">
        <div class="search">
          <AppIcon name="search" :size="18" />
          <input
            v-model="library.busqueda"
            type="search"
            placeholder="Buscar títulos…"
            enterkeyhint="search"
            autocomplete="off"
            aria-label="Buscar por título"
          />
        </div>
        <button class="round opts" :class="{ active: opcionesActivas }" aria-label="Ordenar y filtrar por tag" @click="showOpciones = true">
          <AppIcon name="sliders" :size="20" />
        </button>
      </div>

      <div v-if="canInstall && !settings.installHintDismissed" class="hint">
        <p>Instala la app para abrirla a pantalla completa y proteger mejor tus datos.</p>
        <button class="link" @click="promptInstall()">Instalar</button>
        <button class="icon-btn" aria-label="Descartar" @click="settings.installHintDismissed = true">
          <AppIcon name="close" :size="16" />
        </button>
      </div>

      <button v-if="continuar" class="continue" @click="open(continuar.id)">
        <!-- :key fuerza a recargar la portada cuando cambia el título -->
        <CoverThumb :key="continuar.id" :title-id="continuar.id" />
        <span class="continue-text">
          <small>Continuar leyendo</small>
          <strong>{{ continuar.titulo }}</strong>
          <span class="muted">Página {{ continuar.ultimaPagina + 1 }} de {{ continuar.numPaginas }}</span>
          <span class="track"><span :style="{ width: progreso(continuar) + '%' }" /></span>
        </span>
        <span class="go"><AppIcon name="arrow" :size="18" /></span>
      </button>

      <div class="tabs" role="tablist" aria-label="Filtrar por estado">
        <button
          v-for="f in filtros"
          :key="f.value"
          class="tab"
          :class="{ on: library.filtroEstado === f.value }"
          role="tab"
          :aria-selected="library.filtroEstado === f.value"
          @click="library.filtroEstado = f.value"
        >
          {{ f.label }}
        </button>
      </div>

      <div v-if="library.visibles.length" class="grid">
        <TitleCard v-for="t in library.visibles" :key="t.id" :title="t" @open="open" @menu="menuId = $event" />
      </div>
      <div v-else class="empty small">
        <p>Ningún título coincide.</p>
        <button class="link" @click="limpiarFiltros">Quitar filtros</button>
      </div>
    </template>

    <div v-else-if="library.loaded" class="empty">
      <h2>Tu biblioteca está vacía</h2>
      <p>Importa tus archivos .cbz o .zip. Se guardan solo en este dispositivo y se leen sin conexión.</p>
      <button class="btn primary" @click="pickFiles">Importar archivos</button>
    </div>

    <!-- Los MIME genéricos evitan que el selector de Android deje los .cbz en gris. -->
    <input
      ref="fileInput"
      type="file"
      multiple
      hidden
      accept=".cbz,.zip,application/zip,application/x-zip-compressed,application/vnd.comicbook+zip,application/x-cbz,application/octet-stream"
      @change="onFiles"
    />

    <BottomSheet v-if="showOpciones" title="Ordenar y filtrar" @close="showOpciones = false">
      <p class="group">Ordenar por</p>
      <ul class="options">
        <li v-for="o in ordenes" :key="o.value">
          <button :aria-pressed="library.orden === o.value" @click="library.orden = o.value">
            {{ o.label }} <AppIcon v-if="library.orden === o.value" name="check" :size="18" />
          </button>
        </li>
      </ul>
      <template v-if="library.allTags.length">
        <p class="group">Tag</p>
        <div class="tags">
          <button class="tag" :class="{ on: !library.filtroTag }" @click="library.filtroTag = ''">Todos</button>
          <button
            v-for="t in library.allTags"
            :key="t"
            class="tag"
            :class="{ on: library.filtroTag === t }"
            @click="library.filtroTag = t"
          >
            {{ t }}
          </button>
        </div>
      </template>
      <button class="btn primary block done" @click="showOpciones = false">Listo</button>
    </BottomSheet>

    <TitleActions v-if="menuTitle" :key="menuTitle.id" :title="menuTitle" @close="menuId = null" />
  </main>
</template>

<style scoped>
.library {
  max-width: 1100px;
  margin: 0 auto;
  padding: env(safe-area-inset-top) max(18px, env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom))
    max(18px, env(safe-area-inset-left));
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 0 16px;
}
.topbar h1 {
  font-size: 28px;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
.tools {
  display: flex;
  gap: 10px;
}
.round {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: var(--shadow);
  transition: transform 0.15s;
}
.round:active {
  transform: scale(0.94);
}
.round:disabled {
  opacity: 0.4;
}
.search-row {
  display: flex;
  gap: 10px;
}
.search {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--muted);
}
.search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: none;
  color: var(--text);
  font-size: 15px;
}
.search input::placeholder {
  color: var(--muted);
}
.opts {
  position: relative;
  width: 48px;
  height: 48px;
  background: var(--navy-gradient);
  color: #fff;
}
.opts.active::after {
  content: '';
  position: absolute;
  top: 1px;
  right: 1px;
  width: 11px;
  height: 11px;
  border: 2px solid var(--bg);
  border-radius: 50%;
  background: #3f6fe0;
}
.hint {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 6px 4px 6px 16px;
  border-radius: 18px;
  background: var(--tint);
  font-size: 13px;
}
.hint p {
  flex: 1;
}
.link {
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}
.continue {
  display: flex;
  gap: 14px;
  align-items: center;
  width: 100%;
  margin-top: 18px;
  padding: 14px;
  border-radius: 22px;
  background: var(--navy-gradient);
  color: #fff;
  text-align: left;
  box-shadow: 0 10px 28px rgb(12 26 48 / 0.22);
  transition: transform 0.15s;
}
.continue:active {
  transform: scale(0.985);
}
.continue :deep(.thumb) {
  width: 58px;
  border-radius: 12px;
  background: rgb(255 255 255 / 0.1);
}
.continue-text {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
  font-size: 13px;
}
.continue-text small {
  color: rgb(255 255 255 / 0.65);
  font-size: 12px;
}
.continue-text strong {
  font-size: 17px;
  font-weight: 500;
  letter-spacing: -0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.continue-text .muted {
  color: rgb(255 255 255 / 0.65);
}
.track {
  display: block;
  height: 3px;
  margin-top: 8px;
  border-radius: 2px;
  background: rgb(255 255 255 / 0.18);
  overflow: hidden;
}
.track span {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: #fff;
}
.go {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: #fff;
  color: var(--text);
}
.tabs {
  display: flex;
  gap: 4px;
  margin: 24px -18px 16px;
  padding: 0 18px;
  overflow-x: auto;
  scrollbar-width: none;
}
.tabs::-webkit-scrollbar {
  display: none;
}
.tab {
  flex: none;
  height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
  transition:
    background 0.15s,
    color 0.15s;
}
.tab.on {
  background: var(--accent);
  color: var(--accent-ink);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(clamp(96px, 28vw, 170px), 1fr));
  gap: 20px 14px;
}
.empty {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 22vh 16px 0;
  text-align: center;
  color: var(--muted);
}
.empty h2 {
  color: var(--text);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.02em;
}
.empty p {
  max-width: 300px;
  font-size: 15px;
}
.empty .btn {
  margin-top: 12px;
  padding: 0 24px;
  border-radius: 999px;
}
.empty.small {
  padding-top: 10vh;
}
.group {
  margin: 14px 0 6px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
}
.options {
  margin: 0;
  padding: 0;
  list-style: none;
  border-radius: 16px;
  background: var(--surface-2);
}
.options li + li {
  border-top: 0.5px solid var(--border);
}
.options button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 50px;
  padding: 0 16px;
  font-size: 15px;
  text-align: left;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.tag {
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--muted);
  font-size: 14px;
}
.tag.on {
  background: var(--accent);
  color: var(--accent-ink);
}
.done {
  margin-top: 20px;
}
</style>
