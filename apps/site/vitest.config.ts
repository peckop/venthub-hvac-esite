import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * Yeni sitenin Vitest'i (ALT-261). Kök Vitest `apps/**`'i dışlar (kök vitest.config.ts, test-kosu-kapsami VITEST_DISI);
 * burada toplanan testler yalnız .github/workflows/yeni-site.yml işinde koşar.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': kok } },
  test: {
    root: kok,
    environment: 'jsdom',
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '.next/**'],
  },
})
