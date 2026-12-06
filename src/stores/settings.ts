import { defineStore } from 'pinia'
import { reactive, toRefs, watch } from 'vue'

export type ModoLector = 'paginado' | 'vertical'
export type Direccion = 'ltr' | 'rtl'

interface Settings {
  modo: ModoLector
  direccion: Direccion
  autoMarcarLeido: boolean
  installHintDismissed: boolean
}

// Clave heredada: no cambiarla o se perderían los ajustes guardados.
const STORAGE_KEY = 'lector:settings'
const DEFAULTS: Settings = {
  modo: 'paginado',
  direccion: 'ltr',
  autoMarcarLeido: false,
  installHintDismissed: false,
}

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>
    return {
      modo: raw.modo === 'vertical' ? 'vertical' : 'paginado',
      direccion: raw.direccion === 'rtl' ? 'rtl' : 'ltr',
      autoMarcarLeido: raw.autoMarcarLeido === true,
      installHintDismissed: raw.installHintDismissed === true,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/** Preferencias de la app (pequeñas: viven en localStorage). */
export const useSettingsStore = defineStore('settings', () => {
  const state = reactive(load())
  watch(state, (settings) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      /* almacenamiento no disponible */
    }
  })
  return toRefs(state)
})
