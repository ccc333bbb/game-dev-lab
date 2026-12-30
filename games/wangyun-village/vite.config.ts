import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { yamlData } from './tools/yaml-data.ts';

export default defineConfig({
  base: './',
  plugins: [yamlData(fileURLToPath(new URL('./data', import.meta.url)))],
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 2048,
    rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
