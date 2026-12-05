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
const KEY = 'lector:settings'
const DEFAULTS: Settings = {
  modo: 'paginado',
  direccion: 'ltr',
  autoMarcarLeido: false,
  installHintDismissed: false,
}

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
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
  watch(state, (s) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {
      /* almacenamiento no disponible */
    }
  })
  return { ...toRefs(state) }
})
