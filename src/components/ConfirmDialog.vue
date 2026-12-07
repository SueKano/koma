<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

/** Confirmation for a destructive action, centred above everything else. */
defineProps<{ title: string; confirmLabel: string }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)

// showModal() puts it in the top layer (above any sheet) and makes the rest of the page inert.
onMounted(() => dialog.value?.showModal())
// close() gives the focus back to the button that opened the dialog.
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <!-- Escape: the parent handles `cancel`; .stop keeps the key from reaching the sheet below and closing it too. -->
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
