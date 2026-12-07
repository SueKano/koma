<script setup lang="ts">
import { ref } from 'vue'

/** Field to add one or more comma-separated tags, with existing tags as one-tap suggestions. */
defineProps<{ suggestions: string[] }>()
const emit = defineEmits<{ add: [tags: string[]] }>()

const texto = ref('')

function add(raw: string) {
  const tags = raw.split(',').map((tag) => tag.trim()).filter(Boolean)
  texto.value = ''
  if (tags.length) emit('add', tags)
}
</script>

<template>
  <form class="tag-form" @submit.prevent="add(texto)">
    <input
      v-model="texto"
      class="field"
      placeholder="Añadir tag (separa con comas)"
      enterkeyhint="done"
      autocomplete="off"
      autocapitalize="none"
      aria-label="Nuevo tag"
    />
    <button class="btn" type="submit" :disabled="!texto.trim()">Añadir</button>
  </form>
  <div v-if="suggestions.length" class="chips">
    <button v-for="tag in suggestions" :key="tag" class="chip" @click="add(tag)">+ {{ tag }}</button>
  </div>
</template>

<style scoped src="../styles/components/TagPicker.css"></style>
