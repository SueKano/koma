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

<style scoped>
.intro,
.summary {
  margin-bottom: 10px;
  font-size: 14px;
}
.track {
  height: 6px;
  border-radius: 3px;
  background: var(--surface-2);
  overflow: hidden;
}
.fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.2s;
}
.list {
  margin: 12px 0;
  padding: 0;
  list-style: none;
  max-height: 40dvh;
  overflow-y: auto;
  font-size: 13.5px;
}
.list li {
  display: flex;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 0.5px solid var(--border);
  overflow-wrap: anywhere;
}
.dups li {
  display: block;
}
.state {
  flex: none;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  color: var(--muted);
}
.ok .state {
  color: var(--ok);
}
.error .state,
.error small {
  color: var(--danger);
}
.pendiente .file,
.omitido .file {
  color: var(--muted);
}
.file {
  min-width: 0;
}
.file small {
  display: block;
  font-size: 12px;
}
.spinner.small {
  width: 16px;
  height: 16px;
  border-width: 2px;
}
.actions {
  display: grid;
  gap: 8px;
}
.note {
  font-size: 13px;
  text-align: center;
}
</style>
