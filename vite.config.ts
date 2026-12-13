/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Tauri expects a fixed dev-server port.
export default defineConfig({
  // Unit tests cover plain TypeScript only. Leaving the Svelte plugin out of test runs stops
  // Vitest pre-bundling Svelte, which (after a dependency change) made the next run load a
  // second copy of Vitest and fail with "Vitest failed to find the runner".
  plugins: process.env.VITEST ? [] : [svelte()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
