/** Persistence and usage of the browser storage. */

export interface StorageInfo {
  /** undefined if the browser does not expose the API. */
  persisted?: boolean
  usage?: number
  quota?: number
}

/** Asks the browser not to purge the data when space runs low. */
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
    const estimate = await navigator.storage?.estimate?.()
    info.usage = estimate?.usage
    info.quota = estimate?.quota
  } catch {
    /* API not available */
  }
  return info
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return '—'
  let unitIndex = 0
  let value = bytes
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024
    unitIndex++
  }
  const fractionDigits = value >= 100 || unitIndex === 0 ? 0 : 1
  return `${value.toLocaleString('es', { maximumFractionDigits: fractionDigits })} ${BYTE_UNITS[unitIndex]}`
}
