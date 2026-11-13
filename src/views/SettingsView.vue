<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BottomSheet from '../components/BottomSheet.vue'
import { canInstall, isStandalone, promptInstall } from '../pwa/install'
import { formatBytes, getStorageInfo, requestPersistence, type StorageInfo } from '../pwa/storage'
import {
  downloadBlob,
  exportFull,
  exportMetadata,
  readBackup,
  restoreBackup,
  type Backup,
  type RestoreMode,
} from '../services/backup'
import { errorMessage } from '../services/import'
import { useLibraryStore } from '../stores/library'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'

const library = useLibraryStore()
const settings = useSettingsStore()
const ui = useUiStore()

const storage = ref<StorageInfo>({})
const busy = ref('')
const progress = ref(0)
const backup = shallowRef<Backup | null>(null)
const backupInput = ref<HTMLInputElement | null>(null)
const mensaje = ref('')

async function refreshStorage() {
  storage.value = await getStorageInfo()
}

onMounted(() => {
  void library.load()
  void refreshStorage()
})

async function pedirPersistencia() {
  const ok = await requestPersistence()
  await refreshStorage()
  ui.toast(ok ? 'Almacenamiento persistente activado' : 'El navegador no lo ha concedido. Prueba tras instalar la app.')
}

async function exportar(completo: boolean) {
  if (busy.value) return
  busy.value = completo ? 'Preparando copia completa…' : 'Exportando metadatos…'
  progress.value = 0
  mensaje.value = ''
  try {
    const { blob, fileName } = completo
      ? await exportFull((done, total) => (progress.value = total ? done / total : 1))
      : await exportMetadata()
    downloadBlob(blob, fileName)
    mensaje.value = `Copia generada: ${fileName} (${formatBytes(blob.size)}). Revisa tus descargas.`
  } catch (e) {
    mensaje.value = `No se pudo exportar: ${errorMessage(e)}`
  } finally {
    busy.value = ''
  }
}

async function onBackupFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  mensaje.value = ''
  try {
    backup.value = await readBackup(file)
  } catch (err) {
    mensaje.value = `No se pudo abrir la copia: ${errorMessage(err)}`
  }
}

async function restaurar(mode: RestoreMode) {
  const b = backup.value
  backup.value = null
  if (!b || busy.value) return
  busy.value = 'Restaurando…'
  progress.value = 0
  try {
    const r = await restoreBackup(b, mode, (done, total) => (progress.value = total ? done / total : 1))
    const partes = [`${r.anadidos} añadidos`, `${r.actualizados} actualizados`]
    if (r.omitidos) partes.push(`${r.omitidos} omitidos${b.completo ? '' : ' (no están en este dispositivo)'}`)
    mensaje.value = `Restauración terminada: ${partes.join(', ')}.`
  } catch (e) {
    mensaje.value = `La restauración falló: ${errorMessage(e)}`
  } finally {
    busy.value = ''
    await library.load(true)
    await refreshStorage()
  }
}

function fecha(ms: number) {
  return ms ? new Date(ms).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }) : 'fecha desconocida'
}
</script>

<template>
  <main class="settings">
    <header class="topbar">
      <RouterLink class="icon-btn" to="/" aria-label="Volver"><AppIcon name="back" /></RouterLink>
      <h1>Ajustes</h1>
    </header>

    <section>
      <h2>Lectura</h2>
      <div class="row">
        <span>Modo</span>
        <select v-model="settings.modo" aria-label="Modo de lectura">
          <option value="paginado">Paginado</option>
          <option value="vertical">Scroll vertical</option>
        </select>
      </div>
      <div class="row">
        <span>Dirección (paginado)</span>
        <select v-model="settings.direccion" aria-label="Dirección de lectura">
          <option value="ltr">Izquierda → derecha</option>
          <option value="rtl">Derecha → izquierda</option>
        </select>
      </div>
      <label class="row">
        <span>Marcar como leído al llegar al final</span>
        <input v-model="settings.autoMarcarLeido" class="switch" type="checkbox" />
      </label>
    </section>

    <section>
      <h2>Almacenamiento</h2>
      <div class="row">
        <span>Títulos</span>
        <strong>{{ library.titles.length }}</strong>
      </div>
      <div class="row">
        <span>Espacio usado</span>
        <strong>{{ formatBytes(storage.usage) }}</strong>
      </div>
      <div v-if="storage.quota !== undefined" class="row">
        <span>Límite según el navegador</span>
        <strong class="muted">{{ formatBytes(storage.quota) }}</strong>
      </div>
      <div class="row">
        <span>Almacenamiento persistente</span>
        <strong v-if="storage.persisted" class="ok">Sí</strong>
        <strong v-else-if="storage.persisted === false" class="warn">No</strong>
        <strong v-else class="muted">No disponible</strong>
      </div>
      <template v-if="storage.persisted === false">
        <p class="help">
          Sin persistencia, el navegador puede borrar la biblioteca si el móvil se queda sin espacio. Suele concederse al
          instalar la app.
        </p>
        <button class="btn block" @click="pedirPersistencia">Solicitar persistencia</button>
      </template>
    </section>

    <section>
      <h2>Aplicación</h2>
      <div class="row">
        <span>Instalada</span>
        <strong :class="isStandalone ? 'ok' : 'muted'">{{ isStandalone ? 'Sí' : 'No' }}</strong>
      </div>
      <button v-if="canInstall" class="btn primary block" @click="promptInstall()">Instalar la app</button>
      <p v-else-if="!isStandalone" class="help">
        Para instalarla: menú de Chrome (⋮) → «Añadir a pantalla de inicio» / «Instalar aplicación».
      </p>
    </section>

    <section>
      <h2>Copia de seguridad</h2>
      <p class="help">
        La copia completa incluye todos los archivos y puede ocupar tanto como la biblioteca. La ligera solo guarda
        estados, progreso, tags y títulos: al restaurarla se aplica a los títulos que ya estén importados (mismo archivo).
      </p>
      <div class="stack">
        <button class="btn block" :disabled="!!busy || !library.titles.length" @click="exportar(true)">
          Exportar copia completa
        </button>
        <button class="btn block" :disabled="!!busy || !library.titles.length" @click="exportar(false)">
          Exportar solo metadatos
        </button>
        <button class="btn block" :disabled="!!busy" @click="backupInput?.click()">Importar copia…</button>
      </div>
      <input
        ref="backupInput"
        type="file"
        hidden
        accept=".zip,.json,application/zip,application/json,application/octet-stream"
        @change="onBackupFile"
      />
      <div v-if="busy" class="busy" role="status">
        <p>{{ busy }} {{ Math.round(progress * 100) }} %</p>
        <div class="track"><div :style="{ width: progress * 100 + '%' }" /></div>
        <p class="help">No cierres la app.</p>
      </div>
      <p v-if="mensaje" class="result" role="status">{{ mensaje }}</p>
    </section>

    <p class="foot muted">Todo se guarda en este dispositivo. La app no hace ninguna petición externa.</p>

    <BottomSheet v-if="backup" title="Restaurar copia" @close="backup = null">
      <p class="sheet-text">
        {{ backup.completo ? 'Copia completa' : 'Copia ligera (solo metadatos)' }} del {{ fecha(backup.exportedAt) }} con
        <strong>{{ backup.titles.length }}</strong> títulos.
      </p>
      <div class="stack">
        <button class="btn primary block" @click="restaurar('fusionar')">Fusionar con la biblioteca</button>
        <p class="help">
          {{
            backup.completo
              ? 'Añade los títulos que falten. En los que ya tienes, conserva el progreso más reciente.'
              : 'En los títulos que coincidan, conserva el progreso más reciente y une los tags.'
          }}
        </p>
        <button class="btn danger block" @click="restaurar('reemplazar')">
          {{ backup.completo ? 'Reemplazar la biblioteca' : 'Sobrescribir metadatos' }}
        </button>
        <p class="help">
          {{
            backup.completo
              ? 'Borra todo lo que hay ahora en este dispositivo y deja solo el contenido de la copia.'
              : 'En los títulos que coincidan, impone el estado, progreso, tags y título de la copia.'
          }}
        </p>
        <button class="btn block" @click="backup = null">Cancelar</button>
      </div>
    </BottomSheet>
  </main>
</template>

<style scoped>
.settings {
  max-width: 640px;
  margin: 0 auto;
  padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) calc(32px + env(safe-area-inset-bottom))
    max(16px, env(safe-area-inset-left));
}
.topbar {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 56px;
  margin-left: -10px;
}
.topbar h1 {
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.02em;
}
section {
  margin-top: 14px;
  padding: 16px 18px 18px;
  border-radius: 22px;
  background: var(--surface);
  box-shadow: var(--shadow);
}
h2 {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  border-bottom: 0.5px solid var(--border);
  font-size: 15px;
}
.row:last-child {
  border-bottom: 0;
}
.row select {
  max-width: 55%;
  height: 36px;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: var(--surface-2);
}
.row strong {
  text-align: right;
}
.ok {
  color: var(--ok);
}
.warn {
  color: #c77a12;
}
.help {
  margin: 10px 0;
  color: var(--muted);
  font-size: 13px;
}
.stack {
  display: grid;
  gap: 8px;
}
.stack .help {
  margin: 0 0 6px;
}
.busy {
  margin-top: 14px;
  font-size: 14px;
}
.track {
  height: 6px;
  margin-top: 6px;
  border-radius: 3px;
  background: var(--surface-2);
  overflow: hidden;
}
.track div {
  height: 100%;
  background: var(--accent);
}
.result {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--tint);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.sheet-text {
  margin-bottom: 14px;
  font-size: 15px;
}
.foot {
  margin-top: 20px;
  font-size: 12.5px;
  text-align: center;
}
</style>
