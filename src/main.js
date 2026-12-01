import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useAuthStore } from '@/stores/auth'

// Импортируем наш единственный файл стилей Tailwind v4
import './assets/main.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)

const auth = useAuthStore(pinia)

app.use(router)
app.mount('#app')

// Сессию восстанавливаем параллельно с монтированием: время старта
// ограничено старт-бюджетом в сторе, а guard защищённых роутов ждёт
// вердикт через auth.waitReady() — пустой экран больше не зависит от
// доступности бэкенда
auth.restoreSession()
