import { AsyncLocalStorage } from 'node:async_hooks'
import { unstable_cache } from 'next/cache'
import type { Dil } from '@/lib/dil'
import { adresUret } from '@/lib/rota'
import type { RotaTuru } from '@/lib/rota/tipler'
import { parcaOlcuruBaslat } from './okuma-olcumu'

/**
 * Katalog okumalarının KALICI veri önbelleği (URN-193; plan §2.11, rendering-cache-standard.md satır ~141). Webhook'un
 * `revalidateTag`ı yalnız o etiketi taşıyan önbellekli bir okuma varsa iş görür; bu modül o okumayı kurar. Yalnız
 * `yukleyici.ts` kullanır; servisler (`./index`) saf kalır ve önbelleği bilmez.
 *
 * ÖNBELLEK API'Sİ: `unstable_cache`. Yeni siteyi Next 16.5.1 çalıştırır ve `next.config.ts` `cacheComponents` açmaz; `'use cache'`
 * yönergesi o bayrakla (Next `config-shared.d.ts`: `cacheComponents`, `experimental.useCache`) açılır ve açmak tüm sitenin
 * üretim modelini değiştirir (dinamik erişim Suspense'e zorlanır), yani bu kartın işi değildir. Eski sitenin kalıbı
 * (`unstable_cache(fn, [anahtar, lang, tenantId], { tags, revalidate })()`, her çağrıda kurulan sarmal) aynen izlenir.
 *
 * KURALLAR:
 *  - Anahtar ve etiketlerde KİRACI ve DİL vardır (CLAUDE.md kural 12). Tek dilli okuma (`diller: [dil]`) yalnız o dilin
 *    etiketini taşır; iki dilin kolonlarını birlikte getiren dil bağımsız okuma (`diller: DILLER`) her dilin etiketini taşır ve
 *    anahtarı hangi dillerin etiketini taşıdığını söyler (`tr+en`): dil kümesi değişirse anahtar da değişir, etiketle anahtar ayrışamaz.
 *  - Etiketler çağıranın `etiket.*` kurucularıyla (`@/lib/tazeleme/etiket`) üretilir, burada elle birleştirilmez. Kurucular
 *    kiracıyı bu modülden alır: anahtardaki ve etiketteki kiracı aynı değerdir.
 *  - Okuma `unstable_cache`in İÇİNDE çalışır: içeride çerez ya da oturum okunamaz (Next `cookies()`i bu kapsamda reddeder).
 *    Yalnız çerezsiz anon okuma istemcisi (`supabaseOkumaIstemcisi`) önbelleğe girer; fiyat (oturuma bağlı) BURAYA HİÇ GELMEZ; satış kipi okumasının önbelleğe
 *    girip girmeyeceği ayrı karardır, bu kartta yazılmadı.
 *  - HATA YAZILMAZ: okuma fırlatırsa `unstable_cache` girdiyi yazmaz (hata yükselir, sonraki çağrı yeniden okur). Hata
 *    önbelleklenseydi sayfa kalıcı bozuk kalırdı. Boş sonuç (`null`, `[]`) hata değildir ve yazılır; satırın INSERT'ü
 *    sayfa etiketini zaten çeker.
 *  - Etiket üretilemezse (kural dışı slug, UUID olmayan kiracı) ya da hiç etiket yoksa okuma önbelleksiz yapılır: yanlış
 *    ya da düşürülemeyen girdi yazılmaz (kural dışı girdiyle sınırsız önbellek girdisi açılamaz).
 *  - `revalidate: ONBELLEK_EMNIYET_SN` emniyet kemeridir (eski sitenin ALT-187 değeri): veri önbelleğindeki girdi en çok 24 saat
 *    yaşar. Webhook düşerse bayatlığın üst sınırı 24 saat DEĞİL, yaklaşık 48 saattir: sayfa ISR'si (`revalidate = 86400`)
 *    yeniden üretim anında 24 saate kadar eski bir veri girdisini okuyabilir ve ürettiği sayfa 24 saat daha sunulur. Asıl tazeleme
 *    etikettedir.
 *  - `unstable_cache` sonucu JSON'a çevirip geri okur: servis sonuçları düz satırlardır (Map, Date, undefined taşımaz).
 */

/**
 * Veri önbelleğindeki girdinin en çok yaşayacağı süre (saniye): 24 saat. Webhook düşerse sayfa ISR'si ile birleşince en kötü
 * bayatlık yaklaşık 48 saattir (yukarıdaki emniyet kemeri maddesi).
 */
export const ONBELLEK_EMNIYET_SN = 86400

const ANAHTAR_ONEKI = 'vh-katalog'

export interface KatalogOnbellekGirdisi<T> {
  /** Okumanın kararlı adı: anahtarın parçası, iki okuma aynı girdiyi paylaşmaz. */
  ad: string
  /** Okumanın kiracısı (kural 12). Vitrinde tek kiracı vardır (plan §2.10). */
  kiraciId: string
  /** Okumanın bağlı olduğu diller: tek dilli okumada `[dil]`, dil bağımsız okumada `DILLER`. */
  diller: readonly Dil[]
  /** Sonucu etkileyen her değişken girdi (slug, kimlik); dizgi olmalıdır. */
  girdiler: readonly string[]
  /** (kiracı, dil) -> o dilde okumanın taşıyacağı etiketler. Fırlatırsa okuma önbelleksiz yapılır. */
  etiketler: (kiraciId: string, dil: Dil) => readonly string[]
  /** Çerezsiz okuma. Hata fırlatırsa hiçbir şey yazılmaz. */
  oku: () => Promise<T>
}

const ATLA = new AsyncLocalStorage<true>()

/**
 * `fn` kapsamında HİÇBİR `katalogOnbellegi` parçası önbellekten okumaz ve yazmaz: okuma doğrudan veritabanına gider (URN-436: `anlik` düşürmeden
 * sonra Next önbelleği eski dönerse son çare). Dış `unstable_cache` içinde iç parçalar zaten önbellek okumaz; dış önbellek DIŞINDAKİ doğrudan okumada
 * iç parçalar eski girdi sunabilirdi, bu kapsam onu kapatır.
 */
export function onbellegiAtlayarak<T>(fn: () => Promise<T>): Promise<T> {
  return ATLA.run(true, fn)
}

export async function katalogOnbellegi<T>(g: KatalogOnbellekGirdisi<T>): Promise<T> {
  if (ATLA.getStore() === true) return g.oku()
  let etiketler: string[]
  try {
    etiketler = [...new Set(g.diller.flatMap((dil) => g.etiketler(g.kiraciId, dil)))]
  } catch {
    return g.oku()
  }
  if (etiketler.length === 0) return g.oku()

  // Girdiler `encodeURIComponent` ile kodlanır: Next anahtar parçalarını ',' ile birleştirir, kodlanmayan virgül iki
  // farklı girdi çiftini aynı anahtara indirirdi.
  const anahtar = [ANAHTAR_ONEKI, g.ad, g.kiraciId, g.diller.join('+'), ...g.girdiler.map(encodeURIComponent)]
  // Soğuk yol ölçümü (URN-436): kapsam yoksa `olcer` undefined'dır ve çağrı eskisiyle aynıdır (tek `getStore()` aramasından başka iş yok).
  const olcer = parcaOlcuruBaslat(g.ad)
  // ANAHTAR KURALI: Next 16 `unstable_cache` sabit anahtarı `cb.toString()` + anahtar parçalarıdır. `unstable_cache`'e giden işlev HER İKİ durumda aynı sabit
  // metinli sarmalayıcı olmalı; ölçümlü koşuda `g.oku` yerine `olcer.sar(g.oku)` verilirse aynı parça iki ayrı anahtara yazılır (soğuk koşunun doldurduğunu
  // öteki sayfalar bulamaz). Parçaları `ad` + kiracı + dil + girdiler ayırır (her çağrı noktasının `ad`ı tektir).
  const cagri = olcer === undefined ? g.oku : olcer.sar(g.oku)
  const onbellekli = unstable_cache(() => cagri(), anahtar, { tags: etiketler, revalidate: ONBELLEK_EMNIYET_SN })
  if (olcer === undefined) return onbellekli()
  try {
    return await onbellekli()
  } finally {
    olcer.bitir()
  }
}

/**
 * Satırın KENDİ sayfasının adresi: webhook eşlemesinin (`lib/tazeleme/esleme.ts`) sayfa etiketine koyduğu adresle aynı
 * kurucudur (`adresUret`), bu yüzden etiket ile okuma ayrışamaz. `kimlik` rota kaydının kimliğidir (model için SKU; adres
 * kuralı yalnız model türünde kullanır), `slug` o dildeki adres parçasıdır. Kural dışı slug FIRLATIR (çağıran
 * `katalogOnbellegi` bunu "önbelleksiz oku" diye karşılar).
 */
export function sayfaAdresi(tur: RotaTuru, kimlik: string, slug: string, dil: Dil): string {
  const adres = adresUret({ tur, kimlik, slug: { tr: dil === 'tr' ? slug : null, en: dil === 'en' ? slug : null } }, dil)
  if (adres === null) throw new Error(`sayfa adresi üretilemedi: ${tur}`)
  return adres
}
