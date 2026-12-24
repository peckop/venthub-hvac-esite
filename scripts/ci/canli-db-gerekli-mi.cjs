#!/usr/bin/env node
/**
 * ALT-344 (1. aşama; Recep onayı OPS-791) · CANLI VERİTABANI KAPILARI yalnız canlıyı ilgilendiren değişiklikte koşar.
 *
 * NİÇİN: canlı proje Free planda Nano (0,5 GB; IO tabanı 250 IOPS / 5 MB/s). Her PR ve her master itmesinde DB Advisor
 * (advisor, catalog-integrity, arama davranışı, rls-role-coverage) ve E2E Smoke (admin-smoke) canlıya bağlanıp okuyordu; 20 Aralık'ta
 * 6 saatte ~209 bin okuma, 21 Aralık'ta (13:29Z ve ~14:00Z-22:16Z) disk IO bütçesi tükenip veritabanı bağlantı kabul etmedi. Bu kapıların
 * ölçtüğü şey canlının KENDİSİDİR; kod değişikliği onu değiştiremez. Bu yüzden PR ve master itmesinde kapılar ancak değişiklik canlıyı
 * (migration, edge fonksiyonu, kapı betikleri, kapının kendi iş akışı) ilgilendiriyorsa koşar; geri kalan her şeyi günde 1 kez zamanlı koşu
 * (`schedule`) ve elle tetikleme (`workflow_dispatch`) denetler, kırmızıysa koşu sayfasında görünür uyarı verir.
 *
 * BEDEL (açık yazılır): src/ ve apps/ değişikliğinde (ALT-350 dar giriş/ödeme yolları hariç) admin-smoke (render-döngüsü + ödeme hunisi duman testi) PR'da koşmaz; bozuk bir değişiklik
 * birleşebilir ve ancak ertesi günkü zamanlı koşuda ya da elle tetiklemede görünür. Bu, Recep'in verdiği yük kararıdır (OPS-791).
 *
 * TEK DEĞİŞMEZ: `atla=true` YALNIZ `pull_request` ya da `push` olayında, değişen dosya listesi okunabilir ve boş değilse ve HİÇBİR dosya canlıyla
 * ilgili listeye girmiyorsa üretilir. `schedule`, `workflow_dispatch`, bilinmeyen olay, boş/okunamayan liste, 2000 ve üstü dosya, her git hatası,
 * şüpheli yol (NUL/kontrol karakteri, `..`, `\`, mutlak yol, 1024 karakterden uzun) → `atla=false` (kapılar KOŞAR). Betik fırlatmaz, çıkış kodu DAİMA 0.
 *
 * GERİ DÖNÜŞ ŞARTI: kopya veritabanı / Türkiye sunucusu (ALT-247, 2. aşama: geçici Postgres kopyası) kurulup CI okumaları canlıya gitmez olunca
 * bu daraltma KALDIRILIR ve kapılar her PR'da tam koşar (cetvel: docs/standards/ci-runner-install-standard.md §2.10, canlı DB okuma cetveli).
 *
 * BAĞLAMA ŞARTLARI (iş akışı sağlar; betik DOĞRULAYAMAZ):
 *   1. `pull_request`/`push` olayında varsayılan checkout ve `fetch-depth` >= 2 ile koşturulur (fark: HEAD^1..HEAD).
 *   2. Betik PR'ın/itmenin KENDİ kopyasından değil TABANDAN (`git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs`) çıkarılıp koşturulur; taban
 *      kopyası yoksa çıktı verilmez ve kapılar koşar (kendi karar betiğini değiştirip kapıyı kapatma engeli; degisiklik-sinifi.cjs ile aynı güven sınırı).
 *   3. Tüketici yalnız DARALTMA yönünde koşullanır: `atla` çıktısı eksik, boş ya da `true` dışı HER değerde kapılar koşar.
 *   4. Master itmesinde (`push`) iş akışı `ITME_ONCESI: ${{ github.event.before }}` verir; `HEAD^1` ona eşit değilse (itme birden çok commit içerir, ilk itme, sıfır SHA) süzgeç YOK, kapılar koşar.
 *      İSTİSNA (ALT-361, #3294): db-advisor.yml master itmesinde bu betiği HİÇ koşturmaz (iptalli tek grup: iptal edilen ara commit'in migration'ı
 *      tek commit farkına görünmez), süzgeç db-advisor'da yalnız PR'dadır (`pull_request`); e2e-smoke bu şartı olduğu gibi uygular.
 *
 * Bekçi: INV-CANLI-DB-YOL-SUZGECI-1.
 * Kullanım (komut):     node canli-db-gerekli-mi.cjs      (çalışma dizini = checkout)
 * Kullanım (kütüphane): const { karar } = require('./scripts/ci/canli-db-gerekli-mi.cjs');
 */
'use strict'

const childProcess = require('node:child_process')
const fs = require('node:fs')

/**
 * Canlıyı ilgilendiren yollar: `/` ile biten girdi dizin öneki, diğerleri tam dosya yolu. Bu listedeki bir dosya değişirse kapılar KOŞAR.
 * Test bu listeyi OKUR; listeden bir girdi düşerse ilgili beklenti kırılır.
 */
const CANLI_ILGILI_YOLLAR = Object.freeze([
  'supabase/',
  'scripts/db/',
  'scripts/katalog/katalog-sayim.mjs',
  '.github/ci-bagimliliklari/',
  'e2e/',
  'src/types/database.types.ts',
  'src/lib/rbac.ts',
  'playwright.config.ts',
  // ALT-350 (OPS): admin-smoke giriş ve ödeme hunisini SINAR; bu yolların bozulması ertesi sabahı beklememeli. Yollar e2e/admin-smoke.e2e.ts ve
  // e2e/checkout-smoke.e2e.ts'in dokunduklarından türetildi (login sayfası, sepet, checkout, oturum/sepet bağlamı, yönlendirme, sağlık ve webhook ucu).
  // `src/**` tamamı ve package.json/kilit dosyası bilerek DIŞARIDA (günlük koşu yeter). Bu dosyalar nadiren değişir, DB yükü artmaz.
  'src/middleware.ts',
  'src/app/[lang]/auth/',
  'src/app/[lang]/cart/',
  'src/app/[lang]/checkout/',
  'src/views/checkout/',
  'src/contexts/AuthContext.tsx',
  'src/contexts/AuthContextDefinition.ts',
  'src/contexts/CartContext.tsx',
  'src/contexts/CartProvider.tsx',
  'src/lib/ensureSessionFresh.ts',
  'src/lib/supabase/',
  'src/lib/order.ts',
  'src/lib/orderStatusService.ts',
  'src/app/api/webhook/',
  'src/app/api/health/',
  'src/views/LoginPage.tsx',
  'src/views/CheckoutPage.tsx',
  'src/views/CartPage.tsx',
  'src/hooks/useAuth.ts',
  'src/hooks/useCartHook.ts',
  'src/utils/router.ts',
  // catalog-integrity `src/**` içinde kategori slug değişmezlerini tarar; bugün yalnız şu dört dosya taşır. Yeni dosya slug değişmezi
  // taşırsa bekçi testi (INV-CANLI-DB-YOL-SUZGECI-1, "slug taraması") kırmızı verir ve dosya buraya eklenir.
  'src/app/_components/kategoriSayfasi.tsx',
  'src/components/category/CategoryShowcase.tsx',
  'src/components/home/ApplicationSolutions.tsx',
  'src/views/category/CategoryLandingView.tsx',
  'src/views/admin/',
  'src/lib/admin/',
  'src/components/admin/',
  'src/app/admin/',
  'docs/anon-yazma-politika-ilani.json',
  '.github/workflows/db-advisor.yml',
  '.github/workflows/e2e-smoke.yml',
  'scripts/ci/canli-db-gerekli-mi.cjs',
])
/**
 * ALT-416 (OPS-889): E2E Smoke için PR'da DAHA DAR kapsam (`KAPSAM=e2e` ve olay `pull_request`). E2E Smoke eski sitenin derlemesini ve duman testini
 * CANLI veritabanına karşı koşturur; migration, veri paketi ve kapı betikleri eski sitenin kodunu DEĞİŞTİRMEZ, PR'da koşması canlıya bilgi katmadan
 * yük bindirir (24 Aralık: GitHub koşucularından ~12,9 bin okuma, bunun yarısı bu derleme). Bu yollar E2E için PR'da ilgili SAYILMAZ; DB Advisor için
 * (KAPSAM verilmez) AYNEN ilgilidir. Master itmesi (push), zamanlı ve elle koşu bu daralmadan ETKİLENMEZ: tam liste/tam koşu.
 * Çıkarılan her girdi CANLI_ILGILI_YOLLAR'ın üyesidir (test denetler); eski site koduna etkili yollar (src/, tip dosyası, e2e/, playwright, iş akışı, bu betik) listede KALIR.
 */
const E2E_PR_DISI_YOLLAR = Object.freeze([
  'supabase/',
  'scripts/db/',
  'scripts/katalog/katalog-sayim.mjs',
  '.github/ci-bagimliliklari/',
  'docs/anon-yazma-politika-ilani.json',
  '.github/workflows/db-advisor.yml',
])
/** Atlamanın geçerli olduğu olaylar; bunların dışındaki her olayda kapılar koşar. */
const SURZULEN_OLAYLAR = Object.freeze(['pull_request', 'push'])
const DOSYA_SINIRI = 2000
const EN_UZUN_YOL = 1024
const GIT_ARGUMANLARI = Object.freeze(['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD'])

/** SAF: yol canlıyı ilgilendirir mi? Kuşkulu her yol true (kapılar koşar). */
function yolCanliyiIlgilendirir(yol, kapsam) {
  if (typeof yol !== 'string' || yol.length === 0 || yol.length > EN_UZUN_YOL) return true
  // NUL, C0, DEL, C1, satır/paragraf ayracı, ters bölü, baştaki `/`, Windows sürücüsü: hepsi şüpheli.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\\]/.test(yol)) return true
  if (yol.startsWith('/') || /^[A-Za-z]:/.test(yol)) return true
  const parcalar = yol.split('/')
  if (parcalar.some((p) => p === '..' || p === '.' || p === '')) return true
  // rls-role-coverage yönetim yüzeylerini YEREL tarar: `src/app/**/admin/**` da bu işin girdisidir (denetçi bulgusu, #3163).
  if (yol.startsWith('src/app/') && yol.includes('/admin/')) return true
  const esles = (girdi) => (girdi.endsWith('/') ? yol.startsWith(girdi) : yol === girdi)
  // ALT-416: yalnız `kapsam === 'e2e'` (tam eşitlik) E2E'nin PR'da dışında bıraktığı yolları çıkarır; başka her değer tam listedir.
  if (kapsam === 'e2e' && E2E_PR_DISI_YOLLAR.some(esles)) return false
  return CANLI_ILGILI_YOLLAR.some(esles)
}

/** SAF karar. */
function karar({ olay, dosyalar, itmeTekCommit, kapsam }) {
  if (!SURZULEN_OLAYLAR.includes(olay)) return { atla: false, neden: `olay ${String(olay)}: kapılar koşar (zamanlı/elle/bilinmeyen)` }
  // Master itmesinde fark yalnız SON commit'i görür: itme tek commit değilse (ya da önceki bilinmiyorsa) süzgeç YOK, kapılar koşar.
  if (olay === 'push' && itmeTekCommit !== true) return { atla: false, neden: 'itme tek commit değil ya da önceki commit doğrulanamadı: kapılar koşar' }
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { atla: false, neden: 'değişen dosya listesi boş ya da okunamadı: kapılar koşar' }
  if (dosyalar.length >= DOSYA_SINIRI) return { atla: false, neden: `${dosyalar.length} dosya (sınır ${DOSYA_SINIRI}): kapılar koşar` }
  // Daralma YALNIZ pull_request'te geçerlidir: master itmesi, zamanlı ve elle koşu tam listeyle karar verir.
  const dar = olay === 'pull_request' && kapsam === 'e2e' ? 'e2e' : undefined
  const ilgili = dosyalar.filter((d) => yolCanliyiIlgilendirir(d, dar))
  if (ilgili.length > 0) return { atla: false, neden: `${ilgili.length} dosya canlıyı ilgilendiriyor (migration, edge fonksiyonu, kapı betiği ya da kapının kendisi): kapılar koşar` }
  return { atla: true, neden: `${dosyalar.length} dosyanın hiçbiri canlıyı ilgilendirmiyor: bu koşuda canlı veritabanı OKUNMAZ (günlük zamanlı koşu denetler)` }
}

/** Komut kipi: git farkını okur, `$GITHUB_OUTPUT`a `atla=` ve tek satır `neden=` yazar. Hiçbir koşulda fırlatmaz. */
function calistir(ortam = process.env) {
  let sonuc
  try {
    const cikti = childProcess.execFileSync('git', GIT_ARGUMANLARI, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
    let itmeTekCommit = false
    if (ortam.GITHUB_EVENT_NAME === 'push') {
      const ust = childProcess.execFileSync('git', ['rev-parse', 'HEAD^1'], { encoding: 'utf8', timeout: 30000 }).trim()
      itmeTekCommit = /^[0-9a-f]{40}$/.test(ust) && ust === String(ortam.ITME_ONCESI || '').trim()
    }
    sonuc = karar({ olay: ortam.GITHUB_EVENT_NAME, dosyalar: cikti.split('\0').filter(Boolean), itmeTekCommit, kapsam: ortam.KAPSAM })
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

module.exports = { CANLI_ILGILI_YOLLAR, E2E_PR_DISI_YOLLAR, SURZULEN_OLAYLAR, GIT_ARGUMANLARI, karar, yolCanliyiIlgilendirir, calistir }
