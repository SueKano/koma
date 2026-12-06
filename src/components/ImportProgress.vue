<script setup lang="ts">
import { computed } from 'vue'
import { useImportStore } from '../stores/import'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'

const importer = useImportStore()

const total = computed(() => importer.items.length)
const actual = computed(() => Math.min(total.value, importer.done + 1))
const nombresDuplicados = computed(() => {
  const selection = importer.pending
  return selection ? [...selection.duplicados].map((index) => selection.files[index].name) : []
})

function plural(cantidad: number, palabra: string) {
  return `${cantidad} ${palabra}${cantidad === 1 ? '' : 's'}`
}
</script>

<template>
  <!-- Aviso de duplicados antes de empezar -->
  <BottomSheet v-if="importer.pending" title="Posibles duplicados" @close="importer.resolveDuplicates('cancelar')">
    <p class="muted intro">
      {{ nombresDuplicados.length === 1 ? 'Este archivo ya está' : 'Estos archivos ya están' }}
      en la biblioteca (mismo nombre y tamaño):
    </p>
    <ul class="list dups">
      <li v-for="nombre in nombresDuplicados" :key="nombre">{{ nombre }}</li>
    </ul>
    <div class="actions">
      <button class="btn primary block" @click="importer.resolveDuplicates('omitir')">Omitir duplicados</button>
      <button class="btn block" @click="importer.resolveDuplicates('importar')">Importar todos igualmente</button>
      <button class="btn block" @click="importer.resolveDuplicates('cancelar')">Cancelar</button>
    </div>
  </BottomSheet>

  <!-- Progreso de la cola -->
  <BottomSheet v-else-if="importer.visible" :title="importer.running ? 'Importando…' : 'Importación terminada'" @close="importer.close()">
    <p class="summary">
      <template v-if="importer.running">Archivo {{ actual }} de {{ total }}</template>
      <template v-else>
        {{ plural(importer.counts.ok, 'importado') }}<template v-if="importer.counts.omitido"> · {{ plural(importer.counts.omitido, 'omitido') }}</template
        ><template v-if="importer.counts.error"> · {{ importer.counts.error }} con error</template>
      </template>
    </p>
    <div class="track"><div class="fill" :style="{ width: (total ? (importer.done / total) * 100 : 0) + '%' }" /></div>

    <ul class="list">
      <li v-for="(item, index) in importer.items" :key="index" :class="item.status">
        <span class="state">
          <span v-if="item.status === 'procesando'" class="spinner small" />
          <AppIcon v-else-if="item.status === 'ok'" name="check" :size="16" />
          <AppIcon v-else-if="item.status === 'error'" name="alert" :size="16" />
          <span v-else-if="item.status === 'omitido'">–</span>
          <span v-else>·</span>
        </span>
        <span class="file">
          {{ item.nombre }}
          <small v-if="item.error">{{ item.error }}</small>
          <small v-else-if="item.status === 'omitido'">Omitido (duplicado)</small>
        </span>
      </li>
    </ul>

    <p v-if="importer.running" class="muted note">No cierres la app hasta que termine.</p>
    <button v-else class="btn primary block" @click="importer.close()">Cerrar</button>
  </BottomSheet>
</template>

<style scoped src="../styles/components/ImportProgress.css"></style>
