import { registerSW } from 'virtual:pwa-register'

/** Registra el service worker (precache de la app shell, actualización automática). */
export function registerServiceWorker(): void {
  registerSW({ immediate: true })
}
