/**
 * Copia de seguridad.
 *
 * Completa: un zip (sin compresión, ZIP64) con
 *   manifest.json          metadatos de todos los títulos
 *   covers/<id>.webp|jpg   miniaturas
 *   files/<id>.cbz         archivos originales
 * Ligera: solo el manifest.json (estados, progreso, tags y títulos).
 */
import { ESTADOS, normalizeTags, repo, type Estado, type Title } from '../db'
import { duplicateKey } from './import'
import { buildZip, readEntryBlob, readZipEntries, ZipError, type ZipEntry, type ZipInput } from './zip'

// Identificador heredado: no cambiarlo o las copias ya exportadas dejarían de importarse.
const FORMAT = 'lector-doujins-backup'
const VERSION = 1

interface Manifest {
  format: typeof FORMAT
  version: number
  exportedAt: number
  completo: boolean
  titles: Title[]
}

export interface Backup {
  completo: boolean
  exportedAt: number
  titles: Title[]
  /** Solo en copias completas. */
  source?: Blob
  entries?: Map<string, ZipEntry>
}

export type RestoreMode = 'fusionar' | 'reemplazar'

export interface RestoreResult {
  anadidos: number
  actualizados: number
  omitidos: number
}

export type Progress = (done: number, total: number) => void

async function manifestBlob(completo: boolean, titles: Title[]): Promise<Blob> {
  const manifest: Manifest = { format: FORMAT, version: VERSION, exportedAt: Date.now(), completo, titles }
  return new Blob([JSON.stringify(manifest)], { type: 'application/json' })
}

function stamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export async function exportMetadata(): Promise<{ blob: Blob; fileName: string }> {
  const titles = await repo.getAll()
  return { blob: await manifestBlob(false, titles), fileName: `koma-metadatos-${stamp()}.json` }
}

export async function exportFull(onProgress?: Progress): Promise<{ blob: Blob; fileName: string }> {
  const titles = await repo.getAll()
  const inputs: ZipInput[] = [{ name: 'manifest.json', data: await manifestBlob(true, titles) }]
  for (const t of titles) {
    const file = await repo.getFile(t.id)
    if (!file) continue
    const cover = await repo.getCover(t.id)
    if (cover) {
      inputs.push({ name: `covers/${t.id}.${cover.type === 'image/webp' ? 'webp' : 'jpg'}`, data: cover })
    }
    inputs.push({ name: `files/${t.id}.cbz`, data: file })
  }
  const blob = await buildZip(inputs, onProgress)
  return { blob, fileName: `koma-copia-${stamp()}.zip` }
}

/** Descarga un blob como archivo (carpeta Descargas en Android). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  // El navegador necesita la URL viva hasta que arranca la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function isEstado(v: unknown): v is Estado {
  return typeof v === 'string' && (ESTADOS as readonly string[]).includes(v)
}

function sanitizeTitle(raw: unknown): Title | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id)) return undefined
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  const titulo = typeof r.titulo === 'string' && r.titulo.trim() ? r.titulo.trim() : 'Sin título'
  const numPaginas = Math.trunc(num(r.numPaginas))
  const title: Title = {
    id: r.id,
    titulo,
    nombreArchivo: typeof r.nombreArchivo === 'string' ? r.nombreArchivo : `${titulo}.cbz`,
    numPaginas,
    estado: isEstado(r.estado) ? r.estado : 'sin_leer',
    ultimaPagina: Math.min(Math.trunc(num(r.ultimaPagina)), Math.max(0, numPaginas - 1)),
    tags: Array.isArray(r.tags) ? normalizeTags(r.tags.filter((t): t is string => typeof t === 'string')) : [],
    fechaAnadido: num(r.fechaAnadido, Date.now()),
    tamanoBytes: num(r.tamanoBytes),
  }
  if (typeof r.fechaUltimaLectura === 'number' && Number.isFinite(r.fechaUltimaLectura)) {
    title.fechaUltimaLectura = r.fechaUltimaLectura
  }
  return title
}

function parseManifest(text: string): Omit<Backup, 'source' | 'entries'> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ZipError('La copia de seguridad está dañada (JSON inválido).')
  }
  const m = data as Partial<Manifest> | null
  if (!m || m.format !== FORMAT || !Array.isArray(m.titles)) {
    throw new ZipError('El archivo no es una copia de seguridad de esta app.')
  }
  if (typeof m.version !== 'number' || m.version > VERSION) {
    throw new ZipError('La copia se creó con una versión más nueva de la app.')
  }
  const titles = m.titles.map(sanitizeTitle).filter((t): t is Title => !!t)
  return { completo: m.completo === true, exportedAt: typeof m.exportedAt === 'number' ? m.exportedAt : 0, titles }
}

/** Abre una copia (zip completo o JSON de metadatos) sin restaurar nada todavía. */
export async function readBackup(file: Blob): Promise<Backup> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const isZip = head[0] === 0x50 && head[1] === 0x4b
  if (!isZip) {
    const backup = parseManifest(await file.text())
    return { ...backup, completo: false }
  }
  const entries = new Map((await readZipEntries(file)).map((e) => [e.name, e]))
  const manifestEntry = entries.get('manifest.json')
  if (!manifestEntry) throw new ZipError('El archivo no es una copia de seguridad de esta app.')
  const backup = parseManifest(await (await readEntryBlob(file, manifestEntry)).text())
  if (!backup.completo) return { ...backup, completo: false }
  return { ...backup, source: file, entries }
}

/** Combina metadatos: gana el que se haya leído más recientemente; los tags se unen. */
function mergeMeta(local: Title, remote: Title, overwrite: boolean): Partial<Title> {
  const remoteWins = overwrite || (remote.fechaUltimaLectura ?? 0) > (local.fechaUltimaLectura ?? 0)
  const src = remoteWins ? remote : local
  return {
    titulo: src.titulo,
    estado: src.estado,
    ultimaPagina: Math.min(src.ultimaPagina, Math.max(0, local.numPaginas - 1)),
    fechaUltimaLectura: src.fechaUltimaLectura,
    tags: overwrite ? remote.tags : normalizeTags([...local.tags, ...remote.tags]),
  }
}

export async function restoreBackup(backup: Backup, mode: RestoreMode, onProgress?: Progress): Promise<RestoreResult> {
  const result: RestoreResult = { anadidos: 0, actualizados: 0, omitidos: 0 }
  const full = backup.completo && backup.source && backup.entries

  // «Reemplazar» solo vacía la biblioteca si la copia trae los archivos.
  if (full && mode === 'reemplazar') await repo.clear()

  const local = await repo.getAll()
  const byId = new Map(local.map((t) => [t.id, t]))
  const byKey = new Map(local.map((t) => [duplicateKey(t.nombreArchivo, t.tamanoBytes), t]))
  const total = backup.titles.length
  let done = 0

  for (const remote of backup.titles) {
    const existing = byId.get(remote.id) ?? byKey.get(duplicateKey(remote.nombreArchivo, remote.tamanoBytes))
    if (existing) {
      await repo.update(existing.id, mergeMeta(existing, remote, mode === 'reemplazar'))
      result.actualizados++
    } else if (full) {
      const fileEntry = backup.entries!.get(`files/${remote.id}.cbz`)
      if (!fileEntry) {
        result.omitidos++
      } else {
        const file = await readEntryBlob(backup.source!, fileEntry, 'application/vnd.comicbook+zip')
        const webp = backup.entries!.get(`covers/${remote.id}.webp`)
        const jpg = backup.entries!.get(`covers/${remote.id}.jpg`)
        const cover = webp
          ? await readEntryBlob(backup.source!, webp, 'image/webp')
          : jpg
            ? await readEntryBlob(backup.source!, jpg, 'image/jpeg')
            : undefined
        await repo.add(remote, file, cover)
        byId.set(remote.id, remote)
        result.anadidos++
      }
    } else {
      // Copia ligera: no hay archivo que restaurar para este título.
      result.omitidos++
    }
    onProgress?.(++done, total)
  }
  return result
}
