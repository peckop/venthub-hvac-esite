import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * Yeni sitenin Vitest'i (ALT-261). Kök Vitest `apps/**`'i dışlar (kök vitest.config.ts, test-kosu-kapsami VITEST_DISI);
 * burada toplanan testler yalnız .github/workflows/yeni-site.yml işinde koşar.
 *
 * ORTAM (ALT-493): jsdom her test dosyası için ayrı kurulur (ölçüm: 747 dosyalık koşuda environment 522 sn). DOM gerektirmeyen `.test.ts` dosyaları NODE ortamında koşar;
 * `.test.tsx` dosyaları (bileşen testleri) ve aşağıdaki liste jsdom'da kalır. Dosya başındaki `// @vitest-environment <ad>` her zaman kazanır. Hiçbir dosya silinmedi ya da atlanmadı:
 * iki proje birlikte `**\/*.test.{ts,tsx}` kümesinin TAMAMINI toplar (bekçi: INV-YENI-SITE-ORTAM-1, `src/__tests__/conformance/yeni-site-ortam.test.ts`).
 * Listeye ekleme kuralı: `.test.ts` dosyası DOM'a (window, document, localStorage, ...) dokunuyorsa buraya girer; listedeki her yol var olmalıdır.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))

/** DOM gerektiren `.test.ts` dosyaları (ölçüldü: node ortamında kırmızı; ALT-493). */
export const JSDOM_GEREKLI_TS = [
  'components/ds/jsx-yorum-sizintisi.test.ts',
  'components/kabuk/cerez-kayit.test.ts',
  'components/panel/cikis-uyarisi.test.ts',
  'lib/katalog/icerik/katalog-modu.test.ts',
  'lib/katalog/sayfa/mahal-secimi.test.ts',
  'lib/katalog/sayfa/mekan-izi.test.ts',
  'lib/panel/yardim/yardim.test.ts',
  'lib/teklif/form/taslak-deposu.test.ts',
  'lib/teklif/kiyas-deposu.test.ts',
  'lib/teklif/liste-deposu.test.ts',
] as const

const DISLANAN = ['**/node_modules/**', '.next/**']

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': kok } },
  test: {
    root: kok,
    projects: [
      {
        extends: true,
        test: { name: 'node', environment: 'node', include: ['**/*.test.ts'], exclude: [...DISLANAN, ...JSDOM_GEREKLI_TS] },
      },
      {
        extends: true,
        test: { name: 'jsdom', environment: 'jsdom', include: ['**/*.test.tsx', ...JSDOM_GEREKLI_TS], exclude: DISLANAN },
      },
    ],
  },
})
