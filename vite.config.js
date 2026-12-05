import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Relative base ('./') makes the build work on any GitHub Pages path
// (https://<user>.github.io/<repo>/) as well as a custom domain or local file server.
// Override with VITE_BASE=/my-repo/ if you prefer an absolute base.
export default defineConfig({
  base: process.env.VITE_BASE || './',
  plugins: [react()],
  resolve: {
    alias: [
      // Chart.js UMD bundle is inlined into "standalone HTML" exports so they work offline.
      { find: /^chartjs-umd-source/, replacement: fileURLToPath(new URL('./node_modules/chart.js/dist/chart.umd.min.js', import.meta.url)) },
    ],
  },
  optimizeDeps: { exclude: ['@duckdb/duckdb-wasm'] },
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['chart.js', 'react-chartjs-2'],
          grid: ['react-grid-layout'],
        },
      },
    },
  },
  worker: { format: 'es' },
});
