import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base: './' lets the same build run at a domain root (Netlify) and under a
// sub-path (GitHub Pages project site) without a server.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
