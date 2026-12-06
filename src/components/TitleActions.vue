<script setup lang="ts">
import { computed, ref } from 'vue'
import { ESTADOS, ESTADO_LABEL, type Title } from '../db'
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

const sugerencias = computed(() => library.allTags.filter((tag) => !props.title.tags.includes(tag)).slice(0, 12))

async function guardarNombre() {
  const titulo = nombre.value.trim()
  if (!titulo) nombre.value = props.title.titulo
  else if (titulo !== props.title.titulo) await library.rename(props.title.id, titulo)
}

async function addTag(raw: string) {
  const tags = raw.split(',').map((tag) => tag.trim()).filter(Boolean)
  nuevoTag.value = ''
  if (tags.length) await library.setTags(props.title.id, [...props.title.tags, ...tags])
}

function removeTag(tag: string) {
  return library.setTags(props.title.id, props.title.tags.filter((existing) => existing !== tag))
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
      <button
        v-for="estado in ESTADOS"
        :key="estado"
        :class="{ on: title.estado === estado }"
        @click="library.setEstado(title.id, estado)"
      >
        {{ ESTADO_LABEL[estado] }}
      </button>
    </div>

    <label class="label" for="ta-tag">Tags</label>
    <div v-if="title.tags.length" class="chips">
      <button v-for="tag in title.tags" :key="tag" class="chip on" :aria-label="`Quitar ${tag}`" @click="removeTag(tag)">
        {{ tag }} <AppIcon name="close" :size="13" />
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
      <button v-for="tag in sugerencias" :key="tag" class="chip" @click="addTag(tag)">+ {{ tag }}</button>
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

<style scoped src="../styles/components/TitleActions.css"></style>
