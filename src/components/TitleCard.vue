<script setup lang="ts">
import { ref } from 'vue'
import type { Title } from '../db'
import { useCover } from '../composables/useCover'
import { progreso } from '../stores/library'
import AppIcon from './AppIcon.vue'
import StatusBadge from './StatusBadge.vue'

const props = defineProps<{ title: Title; seleccionando?: boolean; seleccionado?: boolean }>()
const emit = defineEmits<{ open: [id: string]; menu: [id: string]; select: [id: string] }>()

const root = ref<HTMLElement | null>(null)
const { url, missing } = useCover(root, () => props.title.id)

function onCover() {
  if (props.seleccionando) emit('select', props.title.id)
  else emit('open', props.title.id)
}
</script>

<template>
  <!-- A long press on Android fires `contextmenu`: it starts or extends the selection. -->
  <article ref="root" class="card" :class="{ selected: seleccionado }" @contextmenu.prevent="emit('select', title.id)">
    <button
      class="cover"
      :aria-label="seleccionando ? `Seleccionar ${title.titulo}` : `Leer ${title.titulo}`"
      :aria-pressed="seleccionando ? seleccionado : undefined"
      @click="onCover"
    >
      <img v-if="url" :src="url" alt="" draggable="false" decoding="async" />
      <span v-else-if="missing" class="no-cover">{{ title.titulo }}</span>
      <span v-if="title.estado === 'leyendo'" class="bar">
        <span :style="{ width: progreso(title) + '%' }" />
      </span>
      <span v-if="seleccionando" class="pick"><AppIcon v-if="seleccionado" name="check" :size="16" /></span>
    </button>
    <p class="name" :class="{ read: title.estado === 'leido' }">{{ title.titulo }}</p>
    <div class="meta">
      <StatusBadge :title="title" />
      <button v-if="!seleccionando" class="menu" aria-label="Acciones" @click="emit('menu', title.id)">
        <AppIcon name="more" :size="18" />
      </button>
    </div>
  </article>
</template>

<style scoped src="../styles/components/TitleCard.css"></style>
