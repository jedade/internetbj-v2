import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      // garde-fou de Next.js, sans objet hors de la compilation
      'server-only': path('./tests/empty.ts'),
      '@': path('./src'),
    },
  },
  test: { include: ['tests/**/*.test.ts'], unstubGlobals: true },
});
