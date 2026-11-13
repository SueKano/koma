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

<style scoped>
.card {
  min-width: 0;
  /* El navegador no pinta las tarjetas fuera de pantalla. */
  content-visibility: auto;
  contain-intrinsic-size: auto 260px;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.cover {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 16px;
  background: var(--surface-2);
  box-shadow: var(--shadow);
  transition: opacity 0.15s;
}
.cover:active {
  opacity: 0.7;
}
.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.no-cover {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 10px;
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
  overflow: hidden;
}
.bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: rgb(12 26 48 / 0.45);
}
.bar span {
  display: block;
  height: 100%;
  background: #fff;
}
.name {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.name.read {
  color: var(--muted);
}
.meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 26px;
}
.menu {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 26px;
  margin-right: -6px;
  color: var(--muted);
}
</style>
