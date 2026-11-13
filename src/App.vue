<script setup lang="ts">
import ImportProgress from './components/ImportProgress.vue'
import { useUiStore } from './stores/ui'

const ui = useUiStore()
</script>

<template>
  <RouterView />
  <ImportProgress />
  <div class="toasts" aria-live="polite">
    <div v-for="t in ui.toasts" :key="t.id" class="toast">{{ t.text }}</div>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(72px + env(safe-area-inset-bottom));
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.toast {
  max-width: min(90vw, 420px);
  padding: 10px 16px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: var(--shadow);
  font-size: 14px;
  font-weight: 500;
}
</style>
