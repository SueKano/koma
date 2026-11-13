/** Persistencia y uso del almacenamiento del navegador. */

export interface StorageInfo {
  /** undefined si el navegador no expone la API. */
  persisted?: boolean
  usage?: number
  quota?: number
}

/** Pide que los datos no se purguen bajo presión de espacio. */
export async function requestPersistence(): Promise<boolean | undefined> {
  if (!navigator.storage?.persist) return undefined
  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return undefined
  }
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const info: StorageInfo = {}
  try {
    info.persisted = await navigator.storage?.persisted?.()
    const est = await navigator.storage?.estimate?.()
    info.usage = est?.usage
    info.quota = est?.quota
  } catch {
    /* API no disponible */
  }
  return info
}

export function formatBytes(n: number | undefined): string {
  if (n === undefined) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toLocaleString('es', { maximumFractionDigits: v >= 100 || i === 0 ? 0 : 1 })} ${units[i]}`
}
