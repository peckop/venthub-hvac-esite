'use strict'

/**
 * scripts/hijyen/uretilen-kalip.cjs — K5 için "yeniden üretilebilir" ad kalıpları (ARC-456, TEK YER).
 *
 * NİÇİN: git'in yok saydığı dosya uzakta YOKTUR. `.env.local` ve `.vercel/` gibi adlar K2'den (commit) ve K3'ten
 * (`status` izlenmeyen) görünmez, ağaç silinince KALICI kaybolur (ölçüldü: 25 Aralık 2026, vh-alt189). Kapı yok
 * sayılan adları listeler; burada ÜRETİLMİŞ sayılanlar (kurulum/derleme çıktısı) ayıklanır, KALANI ağacı
 * SILINEMEZ yapar. Liste kasıtlı DAR: tanınmayan her ad üretilmemiş sayılır (şüphede silme).
 * Yalnız AD denetlenir; dosya içeriği hiçbir zaman açılmaz.
 *
 * SINIR (denetçi okuması, PR 3909): `git ls-files -o -i --directory` yok sayılan dizini TEK SATIRA katlar; üretilmiş
 * adlı bir dizinin İÇİNDEKİ elle yazılmış dosya görünmez. Bu yüzden jenerik adlar (build, dist, out ...) yalnız
 * kökte ve apps/<ad>/, packages/<ad>/ altında üretilmiş sayılır; `src/build/`, `docs/out/` gibi derin yol üretilmemiş
 * sayılır. `*.log` üretilmiş SAYILMAZ (elle saklanmış günlük olabilir).
 */

/** Araç dizinleri: derinlik fark etmez; içine elle dosya konması beklenmez. */
const HER_YERDE = new Set([
  'node_modules',
  '.next',
  '.turbo',
  '.vitest-cache',
  '.eslintcache',
  'graphify-out',
  '.graphify',
  '.codegraph',
  '.pnpm-store',
  '__pycache__',
  '.pytest_cache',
  '.nyc_output',
  'next-env.d.ts',
  '.wrangler',
  '.DS_Store',
  'Thumbs.db',
])

/** Jenerik adlar: yalnız kökte ve apps/<ad>/, packages/<ad>/ altında üretilmiş sayılır. */
const KOKTE = new Set(['build', 'dist', 'out', 'coverage', '.cache', 'test-results', 'playwright-report'])

/** Yol ya da ad, yeniden üretilebilir bir çıktı mı? (`git ls-files -o -i --directory` biçimi: dizin sonu "/") */
function uretilmisMi(ad) {
  const temiz = String(ad).replace(/\\/g, '/').replace(/\/+$/, '')
  const parcalar = temiz.split('/')
  const son = parcalar[parcalar.length - 1]
  if (HER_YERDE.has(son)) return true
  if (KOKTE.has(son) && (parcalar.length === 1 || (parcalar.length === 3 && (parcalar[0] === 'apps' || parcalar[0] === 'packages')))) return true
  if (son.endsWith('.tsbuildinfo')) return true
  return temiz === 'supabase/.temp' || temiz.endsWith('/supabase/.temp')
}

/** Yok sayılan adlar içinden ÜRETİLMEMİŞ olanlar (K5'i düşürenler). */
function uretilmemis(adlar) {
  return adlar.filter((a) => a && !uretilmisMi(a))
}

module.exports = { uretilmisMi, uretilmemis, HER_YERDE, KOKTE }
