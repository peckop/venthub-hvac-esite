#!/usr/bin/env node
/**
 * OPS-780 / ALT-332 · KAPI DARALTMASI — PR yalnız `apps/site/` ve `docs/` altını değiştiriyorsa CANLI veritabanını okuyan kapılar atlanır.
 *
 * NİÇİN: canlı proje Free planda Nano (0,5 GB); 20 Aralık 14Z-20Z'de CI koşucularından 6 saatte ~209 bin okuma geldi ve disk/işlemci bütçesi
 * tükendi. `apps/site/**` yeni sitedir (eski sitenin `src/`'sini, şemayı ya da db-gate betiklerini DEĞİŞTİREMEZ); `docs/**` hiçbir koda dönüşmez.
 * Bu yollar veritabanı kapılarının (catalog-integrity, arama davranışı, rls-role-coverage, anon-yazma, webhook nöbetçisi) ölçtüğü şeyi
 * değiştiremez; kapıyı koşmak yalnız canlıya yük bindirir. Recep onayı: 21 Aralık 2026 (OPS-780, yazılı).
 *
 * TEK DEĞİŞMEZ: yanlış yön HEP `atla=false` (kapılar koşar). Bir yol ancak AÇIKÇA iki izinli önekten birinin içindeyse atlanabilir; şüpheli,
 * bilinmeyen, mutlak, `..` ya da `\` içeren, kontrol karakterli, 1024 karakterden uzun yol; boş liste; 2000 ve üstü dosya; her git hatası ve
 * `pull_request` dışındaki her olay `atla=false`. Betik fırlatmaz, çıkış kodu DAİMA 0'dır.
 *
 * ATLAMA LİSTESİNE ASLA GİRMEYENLER (bekçi: INV-CANLI-DB-YOL-SUZGECI-1): `supabase/**` (migration), `src/lib/**`, `src/types/database.types.ts`,
 * `scripts/db/**`, `src/views/admin/**`, `src/app/**\/admin/**`, `.github/workflows/**`, `scripts/ci/**` ve listede AÇIKÇA yazılı olmayan her yol.
 *
 * GERİ DÖNÜŞ ŞARTI: kopya veritabanı ya da Türkiye sunucusu (ALT-247) kurulup CI okumaları canlıya gitmez olunca bu daraltma KALDIRILIR ve her PR'da
 * kapılar tam koşar (cetvel: docs/standards/ci-runner-install-standard.md §2.10). Daraltma geçici bir yük kalkanıdır, kalıcı kapı kararı değildir.
 *
 * BAĞLAMA ŞARTLARI (iş akışı bunları sağlar; betik DOĞRULAYAMAZ):
 *   1. Yalnız `pull_request` olayında, varsayılan (birleştirme commit'i) checkout'ta ve `fetch-depth` >= 2 ile koşturulur.
 *   2. Betik PR'ın KENDİ kopyasından değil TABANDAN (`git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs`) çıkarılıp koşturulur; taban kopyası
 *      yoksa çıktı verilmez ve kapılar koşar (PR'ın kendi karar betiğini değiştirip kapıyı kapatması engellenir; degisiklik-sinifi.cjs ile aynı güven sınırı).
 *   3. Tüketici yalnız DARALTMA yönünde koşullanır: `atla` çıktısı eksik, boş ya da `true` dışı HER değerde kapılar koşar.
 *
 * Kullanım (komut):     node canli-db-gerekli-mi.cjs      (çalışma dizini = PR'ın birleştirme commit'i checkout'u)
 * Kullanım (kütüphane): const { karar } = require('./scripts/ci/canli-db-gerekli-mi.cjs');
 */
'use strict'

const childProcess = require('node:child_process')
const fs = require('node:fs')

/** Atlamaya izin veren yol önekleri (`/` ile biter: `apps/site-eski/` ve `docs-ekstra/` eşleşmez). Test bu listeyi OKUR. */
const ATLA_ONEKLERI = Object.freeze(['apps/site/', 'docs/'])
const DOSYA_SINIRI = 2000
const EN_UZUN_YOL = 1024
const GIT_ARGUMANLARI = Object.freeze(['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD'])

/**
 * `docs/` altında olsa da bir KAPININ GİRDİSİ olan dosyalar: asla atlanmaz (denetçi bulgusu 2, #3116).
 * `scripts/db/checks/anon-yazma-nobetcisi.mjs` bu dosyayı okur (rls-role-coverage işi).
 */
const ASLA_ATLANMAZ_YOLLAR = Object.freeze(['docs/anon-yazma-politika-ilani.json'])

/** SAF: yol dar (atlanabilir) sayılabilir mi? Kuşkulu her yol false. */
function yolAtlanabilir(yol) {
  if (typeof yol !== 'string' || yol.length === 0 || yol.length > EN_UZUN_YOL) return false
  if (ASLA_ATLANMAZ_YOLLAR.includes(yol)) return false
  // NUL, C0, DEL, C1, satır/paragraf ayracı, ters bölü, baştaki `/`, Windows sürücüsü: hepsi şüpheli.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\\]/.test(yol)) return false
  if (yol.startsWith('/') || /^[A-Za-z]:/.test(yol)) return false
  const parcalar = yol.split('/')
  if (parcalar.some((p) => p === '..' || p === '.' || p === '')) return false
  return ATLA_ONEKLERI.some((onek) => yol.startsWith(onek) && yol.length > onek.length)
}

/** SAF karar. */
function karar({ olay, dosyalar }) {
  if (olay !== 'pull_request') return { atla: false, neden: `olay ${String(olay)}: kapılar koşar` }
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { atla: false, neden: 'değişen dosya listesi boş ya da okunamadı: kapılar koşar' }
  if (dosyalar.length >= DOSYA_SINIRI) return { atla: false, neden: `${dosyalar.length} dosya (sınır ${DOSYA_SINIRI}): kapılar koşar` }
  const etkili = dosyalar.filter((d) => !yolAtlanabilir(d))
  if (etkili.length > 0) return { atla: false, neden: `${etkili.length} dosya atlama listesi dışında: kapılar koşar` }
  return { atla: true, neden: `${dosyalar.length} dosyanın tümü ${ATLA_ONEKLERI.join(' ve ')} altında: canlı veritabanı kapıları atlanır` }
}

/** Komut kipi: git farkını okur, `$GITHUB_OUTPUT`a `atla=` ve tek satır `neden=` yazar. Hiçbir koşulda fırlatmaz. */
function calistir(ortam = process.env) {
  let sonuc
  try {
    const cikti = childProcess.execFileSync('git', GIT_ARGUMANLARI, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
    sonuc = karar({ olay: ortam.GITHUB_EVENT_NAME, dosyalar: cikti.split('\0').filter(Boolean) })
  } catch (e) {
    sonuc = { atla: false, neden: 'git farkı okunamadı: kapılar koşar' }
  }
  // `neden` dosya adı İÇERMEZ (yalnız sayı ve sabit önek): çıktı enjeksiyonu yok.
  const satir = `atla=${sonuc.atla ? 'true' : 'false'}\nneden=${sonuc.neden.replace(/[\r\n%]/g, ' ')}\n`
  console.log(`::notice::canlı DB kapıları: ${sonuc.atla ? 'ATLANIR' : 'KOŞAR'} — ${sonuc.neden.replace(/[\r\n%]/g, ' ')}`)
  if (ortam.GITHUB_OUTPUT) fs.appendFileSync(ortam.GITHUB_OUTPUT, satir)
  return sonuc
}

if (require.main === module) {
  calistir()
  process.exit(0)
}

module.exports = { ATLA_ONEKLERI, ASLA_ATLANMAZ_YOLLAR, GIT_ARGUMANLARI, karar, yolAtlanabilir, calistir }
