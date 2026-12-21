import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { VITE_DJANGO_ORIGIN } = loadEnv(mode, process.cwd(), 'VITE_')
  const django = VITE_DJANGO_ORIGIN || 'http://127.0.0.1:8001'
  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5174,
      proxy: { '/api/': { target: django, changeOrigin: true } },
    },
  }
})
