import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the same build works on the web, inside Capacitor and inside Electron (file://)
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react()],
})
