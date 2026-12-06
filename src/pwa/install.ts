import { ref } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null

/** true cuando el navegador permite ofrecer la instalación. */
export const canInstall = ref(false)

export const isStandalone = ref(
  typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches,
)

export function listenForInstall(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    canInstall.value = true
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    canInstall.value = false
    isStandalone.value = true
  })
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false
  // El evento solo sirve una vez: se suelta antes de esperar al usuario.
  const installPrompt = deferredPrompt
  deferredPrompt = null
  canInstall.value = false
  await installPrompt.prompt()
  return (await installPrompt.userChoice).outcome === 'accepted'
}
