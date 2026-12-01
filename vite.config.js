import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite' // Подключаем плагин Tailwind v4

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(), // Внедряем Tailwind в цепочку сборки Vite
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0', // Важно: открывает сервер Vite наружу из контейнера во внешнюю Wi-Fi сеть
    port: 5173,
    watch: {
      usePolling: true, // Гарантирует работу автообновления страниц (HMR) внутри Docker на Windows
    },
    proxy: {
      // Бэкенд уже отдаёт API по /api, поэтому путь не переписываем:
      // Path=/api/auth у refresh-cookie должен совпадать с адресом запроса.
      // Адрес Go-сервера задаётся API_PROXY_TARGET (LAN-IP меняются),
      // без переменной — текущий dev-адрес.
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://192.168.1.124:8000',
        changeOrigin: true,
      },
    },
  },
})
