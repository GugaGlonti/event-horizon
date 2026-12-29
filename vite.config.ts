import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const devPort = 43170;

export default defineConfig(({ mode }) => ({
  worker: { format: 'es' },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'isolate-dev-server-cache',
      apply: 'serve',
      config(config, { isPreview }) {
        if (isPreview || mode === 'test' || config.cacheDir) return;
        // Read the merged --port here so a second server cannot replace live dependency chunks.
        return { cacheDir: `node_modules/.vite/port-${config.server?.port ?? devPort}` };
      },
    },
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    port: devPort,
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
