<script setup lang="ts">
import { ref } from 'vue'
import type { Title } from '../db'
import { useCover } from '../composables/useCover'
import { progreso } from '../stores/library'
import AppIcon from './AppIcon.vue'
import StatusBadge from './StatusBadge.vue'

const props = defineProps<{ title: Title }>()
const emit = defineEmits<{ open: [id: string]; menu: [id: string] }>()

const root = ref<HTMLElement | null>(null)
const { url, missing } = useCover(root, () => props.title.id)
</script>

<template>
  <!-- La pulsación larga en Android dispara «contextmenu». -->
  <article ref="root" class="card" @contextmenu.prevent="emit('menu', title.id)">
    <button class="cover" :aria-label="`Leer ${title.titulo}`" @click="emit('open', title.id)">
      <img v-if="url" :src="url" alt="" draggable="false" decoding="async" />
      <span v-else-if="missing" class="no-cover">{{ title.titulo }}</span>
      <span v-if="title.estado === 'leyendo'" class="bar">
        <span :style="{ width: progreso(title) + '%' }" />
      </span>
    </button>
    <p class="name" :class="{ read: title.estado === 'leido' }">{{ title.titulo }}</p>
    <div class="meta">
      <StatusBadge :title="title" />
      <button class="menu" aria-label="Acciones" @click="emit('menu', title.id)">
        <AppIcon name="more" :size="18" />
      </button>
    </div>
  </article>
</template>

<style scoped src="../styles/components/TitleCard.css"></style>
