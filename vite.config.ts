import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    port: 43170,
    strictPort: true,
    // React Fast Refresh retains disposed Fiber roots across repeated Canvas mounts.
    ...(mode === 'editing' ? {} : { hmr: false }),
  },
  preview: { host: '127.0.0.1', port: 43171, strictPort: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
  },
}));
