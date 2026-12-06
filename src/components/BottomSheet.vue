<script setup lang="ts">
import { useEventListener } from '../composables/useEventListener'

defineProps<{ title?: string }>()
const emit = defineEmits<{ close: [] }>()

useEventListener(window, 'keydown', (event) => {
  if (event.key === 'Escape') emit('close')
})
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <section class="sheet" role="dialog" aria-modal="true" :aria-label="title">
        <div class="grip" />
        <h2 v-if="title" class="sheet-title">{{ title }}</h2>
        <slot />
      </section>
    </div>
  </Teleport>
</template>

<style scoped src="../styles/components/BottomSheet.css"></style>
