import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Minimal Vite config: just the React plugin. No backend, no extra tooling.
export default defineConfig({
  plugins: [react()],
})
