import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // The vendor chunk (React + Recharts) is ~675 KB and only changes with dependency updates.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // All files flat at the dist root
        entryFileNames: '[name]-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name]-[hash][extname]',
        // Libraries change rarely: keep them in their own long-lived chunk.
        // Each season JSON is a separate chunk (dynamic import in src/lib/seasons.js).
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
})
