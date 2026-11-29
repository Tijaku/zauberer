import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const clientDir = fileURLToPath(new URL('.', import.meta.url));
const rootDir = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, 'VITE_');
  const backend = env.VITE_DEV_BACKEND_URL || 'http://localhost:3001';

  return {
    envDir: rootDir,
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@wizcord/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      // Allows Discord testing through a cloudflared quick tunnel.
      // For other tunnel domains use __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS.
      allowedHosts: ['.trycloudflare.com'],
      proxy: {
        '/api': { target: backend, changeOrigin: true },
        '/socket.io': { target: backend, changeOrigin: true, ws: true },
        '/.proxy/api': {
          target: backend,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/\.proxy/, ''),
        },
        '/.proxy/socket.io': {
          target: backend,
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/\.proxy/, ''),
        },
      },
    },
    build: {
      outDir: fileURLToPath(new URL('./dist', import.meta.url)),
      emptyOutDir: true,
    },
  };
});
