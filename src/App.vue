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

<style scoped src="./styles/App.css"></style>
