import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// 生徒アプリは教員アプリ（5173）と同時に起動できるよう 5174 を使う
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
  },
  preview: {
    port: 5174,
  },
})
