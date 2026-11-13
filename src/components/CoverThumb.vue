<script setup lang="ts">
import { ref } from 'vue'
import { useCover } from '../composables/useCover'

const props = defineProps<{ titleId: string }>()
const el = ref<HTMLElement | null>(null)
const { url } = useCover(el, () => props.titleId)
</script>

<template>
  <span ref="el" class="thumb"><img v-if="url" :src="url" alt="" draggable="false" /></span>
</template>

<style scoped>
.thumb {
  display: block;
  flex: none;
  width: 54px;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 10px;
  background: var(--surface-2);
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
</style>
