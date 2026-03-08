import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        // Evita loop infinito: express-session grava em sessions/, Vite não deve observar
        ignored: ['**/sessions/**', '**/rag_storage.db*'],
      },
      // Proxy /api para o backend quando Vite roda separado (ex: npx vite)
      proxy: process.env.VITE_API_URL ? undefined : {
        '/api': {
          target: process.env.APP_URL || 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
  };
});
