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

<style scoped src="../styles/components/CoverThumb.css"></style>
