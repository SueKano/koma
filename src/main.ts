import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { listenForInstall } from './pwa/install'
import { registerServiceWorker } from './pwa/register'
import { requestPersistence } from './pwa/storage'
import { useSettingsStore } from './stores/settings'
import './styles/global.css'

listenForInstall()
registerServiceWorker()
void requestPersistence()

const pinia = createPinia()
// Created before mounting so the saved theme applies from the first frame.
useSettingsStore(pinia)
createApp(App).use(pinia).use(router).mount('#app')
