<script setup lang="ts">
import { computed, ref } from 'vue'
import { ESTADOS, ESTADO_LABEL, type Estado, type Title } from '../db'
import { useLibraryStore } from '../stores/library'
import { useUiStore } from '../stores/ui'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'

const props = defineProps<{ title: Title }>()
const emit = defineEmits<{ close: [] }>()

const library = useLibraryStore()
const ui = useUiStore()

const nombre = ref(props.title.titulo)
const nuevoTag = ref('')
const confirmando = ref(false)

const sugerencias = computed(() => library.allTags.filter((t) => !props.title.tags.includes(t)).slice(0, 12))

async function guardarNombre() {
  const v = nombre.value.trim()
  if (!v) nombre.value = props.title.titulo
  else if (v !== props.title.titulo) await library.rename(props.title.id, v)
}

async function addTag(raw: string) {
  const tags = raw.split(',').map((t) => t.trim()).filter(Boolean)
  nuevoTag.value = ''
  if (tags.length) await library.setTags(props.title.id, [...props.title.tags, ...tags])
}

function removeTag(tag: string) {
  return library.setTags(props.title.id, props.title.tags.filter((t) => t !== tag))
}

function setEstado(estado: Estado) {
  return library.setEstado(props.title.id, estado)
}

async function eliminar() {
  const titulo = props.title.titulo
  await library.remove(props.title.id)
  ui.toast(`Eliminado: ${titulo}`)
  emit('close')
}
</script>

<template>
  <BottomSheet :title="title.titulo" @close="emit('close')">
    <label class="label" for="ta-nombre">Título</label>
    <input
      id="ta-nombre"
      v-model="nombre"
      class="field"
      enterkeyhint="done"
      autocomplete="off"
      @blur="guardarNombre"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
    />

    <p class="label">Estado</p>
    <div class="segmented">
      <button v-for="e in ESTADOS" :key="e" :class="{ on: title.estado === e }" @click="setEstado(e)">
        {{ ESTADO_LABEL[e] }}
      </button>
    </div>

    <label class="label" for="ta-tag">Tags</label>
    <div v-if="title.tags.length" class="chips">
      <button v-for="t in title.tags" :key="t" class="chip on" :aria-label="`Quitar ${t}`" @click="removeTag(t)">
        {{ t }} <AppIcon name="close" :size="13" />
      </button>
    </div>
    <form class="tag-form" @submit.prevent="addTag(nuevoTag)">
      <input
        id="ta-tag"
        v-model="nuevoTag"
        class="field"
        placeholder="Añadir tag (separa con comas)"
        enterkeyhint="done"
        autocomplete="off"
        autocapitalize="none"
      />
      <button class="btn" type="submit" :disabled="!nuevoTag.trim()">Añadir</button>
    </form>
    <div v-if="sugerencias.length" class="chips">
      <button v-for="t in sugerencias" :key="t" class="chip" @click="addTag(t)">+ {{ t }}</button>
    </div>

    <p class="info muted">
      {{ title.numPaginas }} páginas · {{ (title.tamanoBytes / 1048576).toFixed(1) }} MB ·
      {{ title.nombreArchivo }}
    </p>

    <div v-if="confirmando" class="confirm">
      <p>¿Eliminar este título y su archivo? No se puede deshacer.</p>
      <div class="row">
        <button class="btn" @click="confirmando = false">Cancelar</button>
        <button class="btn danger" @click="eliminar">Sí, eliminar</button>
      </div>
    </div>
    <button v-else class="btn danger block" @click="confirmando = true">Eliminar</button>
  </BottomSheet>
</template>

<style scoped>
.label {
  display: block;
  margin: 14px 0 6px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
}
.segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.segmented button {
  min-height: 44px;
  border-radius: var(--radius);
  background: var(--surface-2);
  font-size: 14px;
  font-weight: 500;
}
.segmented button.on {
  background: var(--accent);
  color: var(--accent-ink);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--muted);
  font-size: 13px;
}
.chip.on {
  color: var(--text);
}
.tag-form {
  display: flex;
  gap: 8px;
}
.info {
  margin: 16px 0;
  font-size: 12.5px;
  overflow-wrap: anywhere;
}
.confirm p {
  margin-bottom: 10px;
  font-size: 14px;
}
.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
</style>
