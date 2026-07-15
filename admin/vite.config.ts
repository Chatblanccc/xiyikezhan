import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (mode === 'production') {
    if (!env.VITE_API_BASE_URL?.startsWith('https://')) {
      throw new Error('Production admin build requires an HTTPS VITE_API_BASE_URL.');
    }
    if (env.VITE_ENABLE_MOCK_FALLBACK !== 'false') {
      throw new Error('Production admin build must set VITE_ENABLE_MOCK_FALLBACK=false.');
    }
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@xiyi/contracts': fileURLToPath(new URL('../packages/contracts/src/index.ts', import.meta.url)),
      },
    },
    server: {
      port: 5174,
      strictPort: true,
    },
    preview: {
      port: 4174,
    },
    build: {
      target: 'es2022',
      // Keep preview builds debuggable, but never publish application source maps.
      sourcemap: mode !== 'production',
      // Route chunks are split lazily; the shared Ant Design runtime stays below this reviewed ceiling.
      chunkSizeWarningLimit: 800,
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      css: true,
    },
  };
});
