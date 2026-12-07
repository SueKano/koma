<script setup lang="ts">
import { computed, ref } from 'vue'
import { ESTADOS, ESTADO_LABEL, type Estado, type Title } from '../db'
import { errorMessage } from '../services/import'
import { useLibraryStore } from '../stores/library'
import { useUiStore } from '../stores/ui'
import { plural } from '../utils/plural'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import TagPicker from './TagPicker.vue'

/** Actions on several selected titles at once. */
const props = defineProps<{ titles: Title[] }>()
const emit = defineEmits<{ done: [] }>()

const library = useLibraryStore()
const ui = useUiStore()

const panel = ref<'estado' | 'tag' | 'eliminar' | null>(null)
const ocupado = ref(false)

const cuantos = computed(() => plural(props.titles.length, 'título'))

/**
 * Runs an action over a snapshot of the selection: the `titles` prop shrinks or changes
 * while the store updates, so it cannot be iterated directly.
 */
async function aplicar(accion: (title: Title) => Promise<void>, mensaje: string) {
  if (ocupado.value) return
  ocupado.value = true
  panel.value = null
  try {
    for (const title of [...props.titles]) await accion(title)
    ui.toast(mensaje)
  } catch (error) {
    ui.toast(`No se pudo completar: ${errorMessage(error)}`)
  } finally {
    ocupado.value = false
    emit('done')
  }
}

function marcar(estado: Estado) {
  void aplicar((title) => library.setEstado(title.id, estado), `${cuantos.value} marcados como «${ESTADO_LABEL[estado]}»`)
}

function addTags(tags: string[]) {
  void aplicar((title) => library.setTags(title.id, [...title.tags, ...tags]), `Tag añadido a ${cuantos.value}`)
}

function eliminar() {
  void aplicar((title) => library.remove(title.id), `Eliminados: ${cuantos.value}`)
}
</script>

<template>
  <div class="selection-bar" role="toolbar" aria-label="Acciones sobre la selección">
    <button :disabled="ocupado" @click="panel = 'estado'"><AppIcon name="bookmark" /> Estado</button>
    <button :disabled="ocupado" @click="panel = 'tag'"><AppIcon name="tag" /> Tag</button>
    <button class="danger" :disabled="ocupado" @click="panel = 'eliminar'"><AppIcon name="trash" /> Eliminar</button>
  </div>

  <BottomSheet v-if="panel === 'estado'" :title="`Marcar ${cuantos} como…`" @close="panel = null">
    <div class="stack">
      <button v-for="estado in ESTADOS" :key="estado" class="btn block" @click="marcar(estado)">
        {{ ESTADO_LABEL[estado] }}
      </button>
    </div>
  </BottomSheet>

  <BottomSheet v-if="panel === 'tag'" :title="`Añadir un tag a ${cuantos}`" @close="panel = null">
    <TagPicker :suggestions="library.allTags" @add="addTags" />
  </BottomSheet>

  <ConfirmDialog
    v-if="panel === 'eliminar'"
    :title="`¿Eliminar ${cuantos}?`"
    confirm-label="Sí, eliminar"
    @cancel="panel = null"
    @confirm="eliminar"
  >
    Se borrarán con sus archivos y su progreso de lectura.
  </ConfirmDialog>
</template>

<style scoped src="../styles/components/SelectionBar.css"></style>
