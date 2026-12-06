import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  text: string
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  let lastId = 0

  function toast(text: string, durationMs = 2600) {
    const id = ++lastId
    toasts.value.push({ id, text })
    setTimeout(() => {
      toasts.value = toasts.value.filter((shown) => shown.id !== id)
    }, durationMs)
  }

  return { toasts, toast }
})
