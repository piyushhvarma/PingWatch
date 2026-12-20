import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // In dev, the browser calls /api on the Vite server and Vite forwards it to Express. No CORS setup needed.
    proxy: { '/api': 'http://localhost:5000' },
  },
})
