import { registerSW } from 'virtual:pwa-register'

/** Registers the service worker (app shell precache, automatic updates). */
export function registerServiceWorker(): void {
  registerSW({ immediate: true })
}
