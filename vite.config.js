import { defineConfig } from 'vite';
import { securityMeta } from './scripts/security-policy.mjs';

export default defineConfig(({ command }) => ({
  base: '/prop-hunt/',
  build: { chunkSizeWarningLimit: 1600 },
  server: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
    watch: { ignored: ['**/test-results/**', '**/playwright-report/**'] },
  },
  preview: { host: '127.0.0.1', port: 4178, strictPort: true },
  plugins: [{
    name: 'browser-security-policy',
    transformIndexHtml: {
      order: 'post',
      handler: html => securityMeta(html, command === 'serve' ? 5178 : null),
    },
  }],
}));
