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

<style scoped src="../styles/components/StatusBadge.css"></style>
