import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = process.env.BALCAO_API_PROXY

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: apiProxy ? { '/api': apiProxy } : undefined,
  },
})
