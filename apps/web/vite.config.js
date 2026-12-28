import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// In development the app calls /api on this dev server (src/services/api.js), and
// the dev server forwards those requests to the backend in VITE_API_BASE_URL. The
// browser only ever talks to its own origin, so the session cookies stay
// first-party and a sign-in survives a reload, whether the backend runs on this
// Mac or on Render. On Netlify, netlify.toml does the same for the built shop.
const projectDir = fileURLToPath(new URL('.', import.meta.url))

function apiProxy(apiBaseUrl) {
  if (!/^https?:\/\//.test(apiBaseUrl)) return undefined
  const url = new URL(apiBaseUrl)
  const path = url.pathname.replace(/\/$/, '')
  if (!path) return undefined // never proxy "/": that is the app itself
  return { [path]: { target: url.origin, changeOrigin: true, ws: true } }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/react-router')) {
            return 'vendor-router';
          }
          if (id.includes('node_modules/@reduxjs') || id.includes('node_modules/react-redux') || id.includes('node_modules/immer')) {
            return 'vendor-redux';
          }
          if (id.includes('node_modules/axios')) {
            return 'vendor-axios';
          }
        },
      },
    },
  },
  server: {
    allowedHosts: ['.trycloudflare.com'],
    cors: true,
    proxy: apiProxy(loadEnv(mode, projectDir, 'VITE_').VITE_API_BASE_URL || 'http://localhost:5000/api'),
  }
}))
