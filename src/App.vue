<script setup lang="ts">
import ImportProgress from './components/ImportProgress.vue'
import { useUiStore } from './stores/ui'

const ui = useUiStore()
</script>

<template>
  <RouterView />
  <ImportProgress />
  <div class="toasts" aria-live="polite">
    <div v-for="toast in ui.toasts" :key="toast.id" class="toast">{{ toast.text }}</div>
  </div>
</template>

<style scoped src="./styles/App.css"></style>
