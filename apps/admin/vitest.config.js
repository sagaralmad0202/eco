import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Kept separate from vite.config.js so tests don't load the dev proxy, the
// React Compiler babel pass or the build's chunking rules.
export default defineConfig({
  plugins: [react()],
  // vitest 3 predates Vite 8 and transforms test files with esbuild, which
  // ignores plugin-react v6's oxc settings; ask for the automatic JSX runtime.
  esbuild: { jsx: 'automatic' },
  test: {
    // See testSetup.js for why the limits are long.
    setupFiles: ['./src/testSetup.js'],
    testTimeout: 30_000,
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true,
  },
})
