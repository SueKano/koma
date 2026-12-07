<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

/** Confirmación de una acción destructiva, centrada y por encima de todo lo demás. */
defineProps<{ title: string; confirmLabel: string }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)

// showModal() lo sube a la capa superior (encima de cualquier hoja) y deja inerte el resto de la página.
onMounted(() => dialog.value?.showModal())
// close() devuelve el foco al botón que abrió el diálogo.
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <!-- Escape: «cancel» lo gestiona el padre; .stop evita que llegue a la hoja de debajo y la cierre también. -->
  <dialog
    ref="dialog"
    class="confirm"
    aria-labelledby="confirm-title"
    @cancel.prevent="emit('cancel')"
    @keydown.esc.stop
  >
    <span class="icon"><AppIcon name="alert" :size="28" /></span>
    <h2 id="confirm-title">{{ title }}</h2>
    <p class="text"><slot /></p>
    <p class="warning">Esta acción no se puede deshacer.</p>
    <div class="row">
      <button class="btn" autofocus @click="emit('cancel')">Cancelar</button>
      <button class="btn danger" @click="emit('confirm')">{{ confirmLabel }}</button>
    </div>
  </dialog>
</template>

<style scoped src="../styles/components/ConfirmDialog.css"></style>
