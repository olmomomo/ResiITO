import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api se redirige al backend de Express (puerto 3000).
// host: true deja abrir el servidor de desarrollo desde el celular (http://IP-de-tu-PC:5173).
const proxy = { '/api': 'http://localhost:3000' }

export default defineConfig({
  plugins: [react()],
  server: { host: true, proxy },
  preview: { host: true, proxy },
})
