import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { listenForInstall } from './pwa/install'
import { registerServiceWorker } from './pwa/register'
import { requestPersistence } from './pwa/storage'
import './styles/global.css'

listenForInstall()
registerServiceWorker()
void requestPersistence()

createApp(App).use(createPinia()).use(router).mount('#app')
