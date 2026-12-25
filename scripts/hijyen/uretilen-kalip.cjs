'use strict'

/**
 * scripts/hijyen/uretilen-kalip.cjs — K5 için "yeniden üretilebilir" ad kalıpları (ARC-456, TEK YER).
 *
 * NİÇİN: git'in yok saydığı dosya uzakta YOKTUR. `.env.local` ve `.vercel/` gibi adlar K2'den (commit) ve K3'ten
 * (`status` izlenmeyen) görünmez, ağaç silinince KALICI kaybolur (ölçüldü: 25 Aralık 2026, vh-alt189). Kapı yok
 * sayılan adları listeler; burada ÜRETİLMİŞ sayılanlar (kurulum/derleme çıktısı) ayıklanır, KALANI ağacı
 * SILINEMEZ yapar. Liste kasıtlı DAR: tanınmayan her ad üretilmemiş sayılır (şüphede silme).
 * Yalnız AD denetlenir; dosya içeriği hiçbir zaman açılmaz.
 */

const BASENAME_URETILEN = new Set([
  'node_modules',
  '.next',
  '.turbo',
  '.cache',
  '.vitest-cache',
  '.eslintcache',
  'coverage',
  'graphify-out',
  '.graphify',
  'dist',
  'build',
  'out',
  '.codegraph',
  'test-results',
  'playwright-report',
  '.pnpm-store',
  '__pycache__',
  '.pytest_cache',
  '.nyc_output',
  'next-env.d.ts',
  '.wrangler',
  '.DS_Store',
  'Thumbs.db',
])

/** Yol ya da ad, yeniden üretilebilir bir çıktı mı? (`git ls-files -o -i --directory` biçimi: dizin sonu "/") */
function uretilmisMi(ad) {
  const temiz = String(ad).replace(/\\/g, '/').replace(/\/+$/, '')
  const parcalar = temiz.split('/')
  const son = parcalar[parcalar.length - 1]
  if (BASENAME_URETILEN.has(son)) return true
  if (son.endsWith('.tsbuildinfo') || son.endsWith('.log')) return true
  return temiz === 'supabase/.temp' || temiz.endsWith('/supabase/.temp')
}

/** Yok sayılan adlar içinden ÜRETİLMEMİŞ olanlar (K5'i düşürenler). */
function uretilmemis(adlar) {
  return adlar.filter((a) => a && !uretilmisMi(a))
}

module.exports = { uretilmisMi, uretilmemis, BASENAME_URETILEN }
