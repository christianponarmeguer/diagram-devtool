import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Build de la librería: ESM, React/lucide externos, elkjs incluido como dependencia
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: 'src/lib/diagrams/index.ts', formats: ['es'], fileName: () => 'index.js' },
    rollupOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, 'lucide-react', 'elkjs', /^elkjs\//],
    },
  },
})
