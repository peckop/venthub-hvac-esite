import { defineConfig, devices } from '@playwright/test'

/**
 * Yeni sitenin tarayıcı testleri (ALT-273, plan docs/plans/yeni-site-ortak-temel-2026-12-10.md §5 (b)).
 *
 * Kök `playwright.config.ts` eski siteyi (src/) sınar ve yeni siteyi TARAMAZ; bu yapılandırma yalnız `apps/site/e2e/*.e2e.ts`
 * dosyalarını koşar. Dosya adı `.e2e.ts`: Vitest `.test`/`.spec` toplar, bunları toplamaz (kök ve apps/site Vitest'i).
 *
 * Koşu (kökten): `pnpm exec playwright test --config apps/site/playwright.config.ts`. `@playwright/test` ve `@axe-core/playwright`
 * kökün devDependencies'indedir (apps/site'a eklenmez; Docker imajında kurulmaz, bu yüzden e2e klasörü ve bu dosya
 * `Dockerfile.dockerignore`'da dışarıda). SUNUCUYU ÇAĞIRAN BAŞLATIR: derlenmiş uygulama (`pnpm --filter @venthub/site build`, sonra
 * `pnpm --filter @venthub/site exec next start -p 3000 -H 127.0.0.1`); CI'da `.github/workflows/yeni-site.yml` işi `tarayici`.
 * Başka adres için `E2E_BASE_URL`.
 *
 * İki ekran: masaüstü 1440 ve mobil 390 genişlik (plan §5 madde 8 ile aynı iki genişlik); kontrast sonucu yerleşime göre
 * değişebilir, ikisi de ölçülür. Yeniden deneme YOK (`retries: 0`): kararsız bir tarama saklanmasın, görünsün.
 * Kayıt KAPALI (INV-E2E-CIKTI-1 ile aynı ilke): izleme, video ve ekran görüntüsü üretilmez; çıktı hiçbir yerde yüklenmez.
 */
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // İki işçi (ALT-457): dosyalar işçilere dağılır (aynı dosyanın testleri aynı işçide, sırayla); yayındaki siteyi ölçen
  // yeni-site-canli işi tek işçiyle 10 dakikalık adım sınırının dibindeydi (128 test 10:00'da kesildi, yeşil koşu 9:38).
  // Testler ağa bağlıdır (CPU'ya değil); ölçümler zamanlama değil kayma/kontrast eşiği taşır. Başka sayı için E2E_ISCI.
  workers: Number.parseInt(process.env.E2E_ISCI ?? '2', 10),
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    // Giriş animasyonları ölçümü zamanlamaya bağlamasın (kontrast yarı saydam geçiş anında ölçülmesin).
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'masaustu-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobil-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
})
