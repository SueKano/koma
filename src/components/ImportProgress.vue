<script setup lang="ts">
import { computed } from 'vue'
import { useImportStore } from '../stores/import'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'

const imp = useImportStore()

const total = computed(() => imp.items.length)
const actual = computed(() => Math.min(total.value, imp.done + 1))
const ok = computed(() => imp.items.filter((i) => i.status === 'ok').length)
const omitidos = computed(() => imp.items.filter((i) => i.status === 'omitido').length)
const nombresDuplicados = computed(() => {
  const p = imp.pending
  return p ? [...p.duplicados].map((i) => p.files[i].name) : []
})
</script>

<template>
  <!-- Aviso de duplicados antes de empezar -->
  <BottomSheet v-if="imp.pending" title="Posibles duplicados" @close="imp.resolveDuplicates('cancelar')">
    <p class="muted intro">
      {{ nombresDuplicados.length === 1 ? 'Este archivo ya está' : 'Estos archivos ya están' }}
      en la biblioteca (mismo nombre y tamaño):
    </p>
    <ul class="list dups">
      <li v-for="n in nombresDuplicados" :key="n">{{ n }}</li>
    </ul>
    <div class="actions">
      <button class="btn primary block" @click="imp.resolveDuplicates('omitir')">Omitir duplicados</button>
      <button class="btn block" @click="imp.resolveDuplicates('importar')">Importar todos igualmente</button>
      <button class="btn block" @click="imp.resolveDuplicates('cancelar')">Cancelar</button>
    </div>
  </BottomSheet>

  <!-- Progreso de la cola -->
  <BottomSheet v-else-if="imp.visible" :title="imp.running ? 'Importando…' : 'Importación terminada'" @close="imp.close()">
    <p class="summary">
      <template v-if="imp.running">Archivo {{ actual }} de {{ total }}</template>
      <template v-else>
        {{ ok }} importado{{ ok === 1 ? '' : 's' }}<template v-if="omitidos"> · {{ omitidos }} omitido{{ omitidos === 1 ? '' : 's' }}</template
        ><template v-if="imp.errors"> · {{ imp.errors }} con error</template>
      </template>
    </p>
    <div class="track"><div class="fill" :style="{ width: (total ? (imp.done / total) * 100 : 0) + '%' }" /></div>

    <ul class="list">
      <li v-for="(item, i) in imp.items" :key="i" :class="item.status">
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

    <p v-if="imp.running" class="muted note">No cierres la app hasta que termine.</p>
    <button v-else class="btn primary block" @click="imp.close()">Cerrar</button>
  </BottomSheet>
</template>

<style scoped src="../styles/components/ImportProgress.css"></style>
