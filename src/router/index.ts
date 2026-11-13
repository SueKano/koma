import { createRouter, createWebHashHistory } from 'vue-router'
import LibraryView from '../views/LibraryView.vue'

export const router = createRouter({
  // Hash history: funciona en cualquier hosting estático y offline sin reglas de servidor.
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'library', component: LibraryView },
    { path: '/leer/:id', name: 'reader', component: () => import('../views/ReaderView.vue'), props: true },
    { path: '/ajustes', name: 'settings', component: () => import('../views/SettingsView.vue') },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
