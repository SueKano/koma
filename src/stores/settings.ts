import { defineStore } from 'pinia'
import { reactive, toRefs, watch } from 'vue'
import { applyTheme, type Tema } from '../pwa/theme'

export type ModoLector = 'paginado' | 'vertical'
export type Direccion = 'ltr' | 'rtl'

interface Settings {
  modo: ModoLector
  direccion: Direccion
  autoMarcarLeido: boolean
  installHintDismissed: boolean
  tema: Tema
}

// Legacy key: changing it would lose the saved settings.
const STORAGE_KEY = 'lector:settings'
const DEFAULTS: Settings = {
  modo: 'paginado',
  direccion: 'ltr',
  autoMarcarLeido: false,
  installHintDismissed: false,
  tema: 'auto',
}

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>
    return {
      modo: raw.modo === 'vertical' ? 'vertical' : 'paginado',
      direccion: raw.direccion === 'rtl' ? 'rtl' : 'ltr',
      autoMarcarLeido: raw.autoMarcarLeido === true,
      installHintDismissed: raw.installHintDismissed === true,
      tema: raw.tema === 'claro' || raw.tema === 'oscuro' ? raw.tema : 'auto',
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/** App preferences (small, so they live in localStorage). */
export const useSettingsStore = defineStore('settings', () => {
  const state = reactive(load())
  watch(state, (settings) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      /* storage not available */
    }
  })
  watch(() => state.tema, applyTheme, { immediate: true })
  return toRefs(state)
})
