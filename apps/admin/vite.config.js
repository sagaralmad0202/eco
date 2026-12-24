import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// In development the admin calls /api on this dev server, which forwards it to
// the backend in VITE_API_BASE_URL, live connection (ws) included. The browser
// only talks to its own origin, so the sign-in cookies stay first-party. Same
// idea as apps/web.
const projectDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectDir, 'VITE_')
  const api = new URL(env.VITE_API_BASE_URL || '/api', 'http://localhost:5000')
  return {
    plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
    server: {
      port: 5174, // the shop uses 5173
      strictPort: true,
      proxy: { [api.pathname.replace(/\/$/, '')]: { target: api.origin, changeOrigin: true, ws: true } },
    },
  }
})
