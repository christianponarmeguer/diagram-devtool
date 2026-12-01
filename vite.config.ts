import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Playground de desarrollo (npm run dev)
export default defineConfig({
  plugins: [react()],
  root: '.',
  build: { outDir: 'dist-playground' },
})
