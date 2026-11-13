<script setup lang="ts">
import { computed } from 'vue'
import type { Title } from '../db'
import { progreso } from '../stores/library'

const props = defineProps<{ title: Title }>()

const label = computed(() => {
  switch (props.title.estado) {
    case 'leido':
      return 'Leído'
    case 'leyendo':
      return `${progreso(props.title)} %`
    default:
      return 'Sin leer'
  }
})
</script>

<template>
  <!-- Estado como línea de texto discreta; lo no leído se marca con un punto. -->
  <span class="status" :class="title.estado"><i v-if="title.estado === 'sin_leer'" class="dot" />{{ label }}</span>
</template>

<style scoped>
.status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #3f6fe0;
}
.sin_leer {
  color: var(--text);
}
</style>
