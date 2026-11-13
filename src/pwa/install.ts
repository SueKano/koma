import { ref } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null

/** true cuando el navegador permite ofrecer la instalación. */
export const canInstall = ref(false)

export const isStandalone = ref(
  typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches,
)

export function listenForInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    canInstall.value = true
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    canInstall.value = false
    isStandalone.value = true
  })
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const ev = deferred
  deferred = null
  canInstall.value = false
  await ev.prompt()
  return (await ev.userChoice).outcome === 'accepted'
}
