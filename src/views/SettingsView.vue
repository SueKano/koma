<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BottomSheet from '../components/BottomSheet.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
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
const confirmandoReemplazo = ref(false)

async function refreshStorage() {
  storage.value = await getStorageInfo()
}

function onProgress(done: number, total: number) {
  progress.value = total ? done / total : 1
}

onMounted(() => {
  void library.load()
  void refreshStorage()
})

async function pedirPersistencia() {
  const granted = await requestPersistence()
  await refreshStorage()
  ui.toast(granted ? 'Almacenamiento persistente activado' : 'El navegador no lo ha concedido. Prueba tras instalar la app.')
}

async function exportar(completo: boolean) {
  if (busy.value) return
  busy.value = completo ? 'Preparando copia completa…' : 'Exportando metadatos…'
  progress.value = 0
  mensaje.value = ''
  try {
    const { blob, fileName } = completo ? await exportFull(onProgress) : await exportMetadata()
    downloadBlob(blob, fileName)
    mensaje.value = `Copia generada: ${fileName} (${formatBytes(blob.size)}). Revisa tus descargas.`
  } catch (error) {
    mensaje.value = `No se pudo exportar: ${errorMessage(error)}`
  } finally {
    busy.value = ''
  }
}

async function onBackupFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  mensaje.value = ''
  try {
    backup.value = await readBackup(file)
  } catch (error) {
    mensaje.value = `No se pudo abrir la copia: ${errorMessage(error)}`
  }
}

async function restaurar(mode: RestoreMode) {
  const selected = backup.value
  backup.value = null
  confirmandoReemplazo.value = false
  if (!selected || busy.value) return
  busy.value = 'Restaurando…'
  progress.value = 0
  try {
    const result = await restoreBackup(selected, mode, onProgress)
    const partes = [`${result.anadidos} añadidos`, `${result.actualizados} actualizados`]
    if (result.omitidos) {
      partes.push(`${result.omitidos} omitidos${selected.completo ? '' : ' (no están en este dispositivo)'}`)
    }
    mensaje.value = `Restauración terminada: ${partes.join(', ')}.`
  } catch (error) {
    mensaje.value = `La restauración falló: ${errorMessage(error)}`
  } finally {
    busy.value = ''
    await library.load(true)
    await refreshStorage()
  }
}

function fecha(epochMs: number) {
  return epochMs ? new Date(epochMs).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }) : 'fecha desconocida'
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
        <span>Tema</span>
        <select v-model="settings.tema" aria-label="Tema">
          <option value="auto">Automático</option>
          <option value="claro">Claro</option>
          <option value="oscuro">Oscuro</option>
        </select>
      </div>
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
        <button class="btn danger block" @click="confirmandoReemplazo = true">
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

      <ConfirmDialog
        v-if="confirmandoReemplazo"
        :title="backup.completo ? '¿Reemplazar la biblioteca?' : '¿Sobrescribir los metadatos?'"
        :confirm-label="backup.completo ? 'Sí, reemplazar' : 'Sí, sobrescribir'"
        @cancel="confirmandoReemplazo = false"
        @confirm="restaurar('reemplazar')"
      >
        <template v-if="backup.completo">
          Se borrarán los <strong>{{ library.titles.length }}</strong> títulos de este dispositivo, con su progreso, y
          quedará solo lo que hay en la copia.
        </template>
        <template v-else>
          Los títulos que coincidan tomarán el estado, el progreso, los tags y el título de la copia.
        </template>
      </ConfirmDialog>
    </BottomSheet>
  </main>
</template>

<style scoped src="../styles/views/SettingsView.css"></style>
