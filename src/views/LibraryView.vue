<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import BottomSheet from '../components/BottomSheet.vue'
import CoverThumb from '../components/CoverThumb.vue'
import SelectionBar from '../components/SelectionBar.vue'
import TitleActions from '../components/TitleActions.vue'
import TitleCard from '../components/TitleCard.vue'
import { ESTADO_LABEL, type Estado } from '../db'
import { canInstall, promptInstall } from '../pwa/install'
import { useImportStore } from '../stores/import'
import { progreso, useLibraryStore, type Orden } from '../stores/library'
import { useSettingsStore } from '../stores/settings'
import { plural } from '../utils/plural'

const router = useRouter()
const library = useLibraryStore()
const importer = useImportStore()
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
/** An order or tag other than the default is active. */
const opcionesActivas = computed(() => library.orden !== 'anadido' || !!library.filtroTag)

const continuar = computed(() => library.continuar)

const seleccion = ref(new Set<string>())
/** Selected titles that still exist; selection mode lasts while there is at least one. */
const seleccionados = computed(() => library.titles.filter((title) => seleccion.value.has(title.id)))
const seleccionando = computed(() => seleccionados.value.length > 0)
const todosSeleccionados = computed(() => library.visibles.every((title) => seleccion.value.has(title.id)))

function alternar(id: string) {
  if (!seleccion.value.delete(id)) seleccion.value.add(id)
}
function seleccionarTodos() {
  for (const title of library.visibles) seleccion.value.add(title.id)
}
function salirSeleccion() {
  seleccion.value.clear()
}
onMounted(() => library.load())

function pickFiles() {
  fileInput.value?.click()
}
function onFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = '' // allows picking the same files again
  void importer.start(files)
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
  <main class="library" :class="{ selecting: seleccionando }">
    <header v-if="seleccionando" class="topbar selection">
      <button class="icon-btn" aria-label="Salir de la selección" @click="salirSeleccion">
        <AppIcon name="close" />
      </button>
      <h1>{{ plural(seleccionados.length, 'seleccionado') }}</h1>
      <button class="link" @click="todosSeleccionados ? salirSeleccion() : seleccionarTodos()">
        {{ todosSeleccionados ? 'Ninguno' : 'Todos' }}
      </button>
    </header>
    <header v-else class="topbar">
      <h1>Biblioteca</h1>
      <div class="tools">
        <button class="round" aria-label="Importar archivos" :disabled="importer.running" @click="pickFiles">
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
        <!-- :key forces the cover to reload when the title changes -->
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
          v-for="filtro in filtros"
          :key="filtro.value"
          class="tab"
          :class="{ on: library.filtroEstado === filtro.value }"
          role="tab"
          :aria-selected="library.filtroEstado === filtro.value"
          @click="library.filtroEstado = filtro.value"
        >
          {{ filtro.label }}
        </button>
      </div>

      <div v-if="library.visibles.length" class="grid">
        <TitleCard
          v-for="title in library.visibles"
          :key="title.id"
          :title="title"
          :seleccionando="seleccionando"
          :seleccionado="seleccion.has(title.id)"
          @open="open"
          @menu="menuId = $event"
          @select="alternar"
        />
      </div>
      <div v-else class="empty small">
        <p>Ningún título coincide.</p>
        <button class="link" @click="limpiarFiltros">Quitar filtros</button>
      </div>
    </template>

    <div v-else-if="library.loaded" class="empty">
      <h2>Tu biblioteca está vacía</h2>
      <p>
        Importa tus archivos .cbz o .zip, o un zip que contenga varios. Se guardan solo en este dispositivo y se leen sin
        conexión.
      </p>
      <button class="btn primary" @click="pickFiles">Importar archivos</button>
    </div>

    <!-- The generic MIME types stop the Android picker from greying out .cbz files. -->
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
        <li v-for="opcion in ordenes" :key="opcion.value">
          <button :aria-pressed="library.orden === opcion.value" @click="library.orden = opcion.value">
            {{ opcion.label }} <AppIcon v-if="library.orden === opcion.value" name="check" :size="18" />
          </button>
        </li>
      </ul>
      <template v-if="library.allTags.length">
        <p class="group">Tag</p>
        <div class="tags">
          <button class="tag" :class="{ on: !library.filtroTag }" @click="library.filtroTag = ''">Todos</button>
          <button
            v-for="tag in library.allTags"
            :key="tag"
            class="tag"
            :class="{ on: library.filtroTag === tag }"
            @click="library.filtroTag = tag"
          >
            {{ tag }}
          </button>
        </div>
      </template>
      <button class="btn primary block done" @click="showOpciones = false">Listo</button>
    </BottomSheet>

    <TitleActions v-if="menuTitle" :key="menuTitle.id" :title="menuTitle" @close="menuId = null" @select="alternar" />
    <SelectionBar v-if="seleccionando" :titles="seleccionados" @done="salirSeleccion" />
  </main>
</template>

<style scoped src="../styles/views/LibraryView.css"></style>
