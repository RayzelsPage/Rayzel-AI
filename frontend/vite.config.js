import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../public', // build directly into server public folder for simple deployment
    emptyOutDir: false
  }
})
