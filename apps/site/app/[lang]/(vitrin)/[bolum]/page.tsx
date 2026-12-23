import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil, dilParams } from '@/lib/dil'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { urunlerKokuMu } from '@/lib/katalog/sayfa/icerik'
import { markalarKokuMu } from '@/lib/katalog/sayfa/marka'
import { BASLIK_ANAHTARLARI } from '@/lib/katalog/sayfa/metin'
import { UYGULAMA_ALANLARI_BOLUMU } from '@/lib/katalog/sayfa/anasayfa-adres'
import { uygulamaAlanlariKokuMu } from '@/lib/katalog/sayfa/uygulama-alanlari'
import { belgeMarkaLogolari } from '@/lib/katalog/sayfa/belgeler-logo'
import { KATALOG_HAZIRLIGI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import { sayfasizBolumler } from '@/lib/rota/sayfasiz'
import { sahteOrtamBayragiVarMi } from '@/lib/supabase/derleme-asamasi'
import { belgelerGovdesi } from './_bilesen/belgeler'
import { bilgiMerkeziGovdesi, bilgiMerkeziKokuMu, bilgiMerkeziUstVerisi } from './_bilesen/bilgi-merkezi'
import { hakkimizdaGovdesi } from './_bilesen/hakkimizda'
import { hesaplaGovdesi } from './_bilesen/hesapla'
import { destekGovdesi } from './_bilesen/destek'
import { iletisimGovdesi } from './_bilesen/iletisim'
import { karsilastirGovdesi } from './_bilesen/karsilastir'
import { markalarGovdesi } from './_bilesen/markalar-govdesi'
import { siteHaritasiGovdesi } from './_bilesen/site-haritasi'
import { uygulamaAlanlariGovdesi } from './_bilesen/uygulama-alanlari'
import { kokBulucuVerisi, kokGruplariYukle } from './_bilesen/kok-bulucu-veri'
import { urunlerKokuGovdesi } from './_bilesen/urunler-koku'

/**
 * Ürünler kökü: `/tr/urunler`, `/en/products` (URN-189, OPS-754). Kök kategorileri ve alt kategorilerini kart olarak verir;
 * menünün "Ürünler" bağlantısı buraya gelir. Tek parçalı adresler: ürünler kökü, marka listesi (`/tr/markalar`, `/en/brands`, URN-202),
 * Hakkımızda, site haritası, uygulama alanları listesi (`/tr/uygulama-alanlari`, `/en/applications`, URN-233) ve Bilgi Merkezi listesi (`/tr/bilgi-merkezi`, `/en/knowledge-hub`, URN-204;
 * yazı sayfaları `[slug]` rotasındadır). Cetvel: rendering-cache-standard.md §1 (statik +
 * ISR); tazeleme kategori ağacı yükleyicisinin `liste(kategori)` etiketi, `revalidate` 24 saatlik yedek ([slug] sayfasıyla aynı).
 * Statik: çerez, başlık ve `searchParams` okunmaz.
 */
export const revalidate = 86400

type KokParametreleri = { params: Promise<{ lang: string; bolum: string }> }

/**
 * Sabit sayfa: site haritası (URN-242). Segment iki dilde de TR adıdır: `/en/sitemap` içeride klasöre yazılır
 * (`lib/rota/ic-yazim.ts`, ALT-320); ad rota tablosundan okunur, elle yazılmaz.
 */
const HARITA_BOLUMU = rotaAdresi('sabit', 'site-haritasi', 'tr')?.split('/').pop()

/** Sabit sayfa: Hakkımızda (URN-208); adres kuralı site haritasıyla aynı (`/en/about` içeride bu segmente yazılır). */
const HAK_BOLUMU = rotaAdresi('sabit', 'hakkimizda', 'tr')?.split('/').pop()

/** Sabit sayfa: İletişim (URN-240); adres kuralı aynı (`/en/contact` içeride bu segmente yazılır). */
const ILET_BOLUMU = rotaAdresi('sabit', 'iletisim', 'tr')?.split('/').pop()

/** Sabit sayfa: Belgeler / İndirme Merkezi (URN-205, TSR-156); adres kuralı aynı (`/en/documents` içeride bu segmente yazılır). */
const BELGE_BOLUMU = rotaAdresi('sabit', 'belgeler', 'tr')?.split('/').pop()

/**
 * Sayfası henüz olmayan tek parçalı sabit adresler (TSR-157): teklif listesi, sepet vb. Rota tablosundan türetilir
 * (`sayfasizBolumler`), elle ad yazılmaz; sayfası çizilen ya da kendi klasörü olan kayıtlar çıkarılır. Sayfa `notFound()` verir.
 */
const SAYFALI_SABITLER: ReadonlySet<string> = new Set(['belgeler', 'hakkimizda', 'destek', 'iletisim', 'site-haritasi', 'arama', 'hesap', 'hesapla', 'karsilastir'])

/** Sabit sayfa: Karşılaştır (URN-270, TSR-165); adres kuralı aynı (`/en/compare` içeride bu segmente yazılır). noindex, statik; seçim istemcide. */
const KARS_BOLUMU = rotaAdresi('sabit', 'karsilastir', 'tr')?.split('/').pop()
const SAYFASIZ_BOLUMLER = sayfasizBolumler(SAYFALI_SABITLER)

/** Sabit sayfa: Hesapla (URN-206, TSR-166); adres kuralı aynı (`/en/calculate` içeride bu segmente yazılır). */
const HESAPLA_BOLUMU = rotaAdresi('sabit', 'hesapla', 'tr')?.split('/').pop()

/** Sabit sayfa: Destek (URN-241); adres kuralı aynı (`/en/support` içeride bu segmente yazılır). */
const DESTEK_BOLUMU = rotaAdresi('sabit', 'destek', 'tr')?.split('/').pop()

/** Sabit sayfanın üst verisi: canonical ve hreflang rota tablosundan, karşılıklı; açıklama verilirse eklenir. */
function sabitUstVerisi(kimlik: string, lang: Dil, title: string, description?: string): Metadata {
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('sabit', kimlik, dil)
    if (adres !== null) languages[dil] = adres
  }
  const alternates = { canonical: languages[lang], languages }
  return description === undefined ? { title, alternates } : { title, description, alternates }
}

/** Marka listesinin üst verisi (URN-202): başlık ve açıklama sözlükten, canonical ve hreflang rota tablosundan (karşılıklı). */
function markalarUstVerisi(lang: Dil): Metadata {
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('kok', 'markalar', dil)
    if (adres !== null) languages[dil] = adres
  }
  const s = sozluk(lang)
  return { title: s['tx.markalarB'], description: s['tx.markalarA'], alternates: { canonical: languages[lang], languages } }
}

/**
 * Uygulama alanları listesinin üst verisi (URN-233, UA-43): başlık ve açıklama sözlükten, canonical ve hreflang rota tablosundan (karşılıklı); dizine girer (noindex yok).
 * Açıklama aday metni `ds.ua-liste-alt`tır (UA-43: karar Ürün/GEO'da; ayrı açıklama metni yazılmadı).
 */
function uygulamaAlanlariUstVerisi(lang: Dil): Metadata {
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('kok', UYGULAMA_ALANLARI_BOLUMU, dil)
    if (adres !== null) languages[dil] = adres
  }
  const s = sozluk(lang)
  return { title: s['ds.uygulama-alanlari'], description: s['ds.ua-liste-alt'], alternates: { canonical: languages[lang], languages } }
}

/*
 * `dynamicParams = false` BURADA YOK (ALT-375): telefon varyantı parçası (`trm`, `enm`) `generateStaticParams` listesinde değil
 * (derlemede üretilmez, ilk istekte üretilip önbelleğe yazılır: ISR); `false` iken proxy'nin içeride yazdığı `/trm/urunler` 404 olurdu
 * (ana sayfada aynı sorun, bkz. `(vitrin)/page.tsx`). Listede olmayan bölüm adı artık sayfanın içinde `notFound()` alır (bu dosyanın
 * sonundaki kapı); önbellek girdisi AÇMADIĞI ölçüldü (`kaynak-bekcisi.test.ts` ve ALT-375 raporu).
 */

/**
 * Her dil için o dilin ürünler bölümü, Hakkımızda ve sabit site haritası. Katalog hazır değilse ürünler kökü ve sayıları
 * katalogdan gelen Hakkımızda üretilmez (derleme düşmez, sayfa 404); site haritası yine üretilir (`dynamicParams=false`: burada olmayan adres kalıcı 404'tür).
 */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!dilMi(params.lang)) return []
  const sabit = [HARITA_BOLUMU, ILET_BOLUMU, DESTEK_BOLUMU, BELGE_BOLUMU, KARS_BOLUMU, HESAPLA_BOLUMU, ...SAYFASIZ_BOLUMLER].flatMap((bolum) => (bolum === undefined ? [] : [{ bolum }]))
  if (!(await katalogHazirMi(KATALOG_HAZIRLIGI))) return sabit
  const hak = HAK_BOLUMU === undefined ? [] : [{ bolum: HAK_BOLUMU }]
  return [
    { bolum: BOLUMLER.urunler[params.lang] },
    { bolum: BOLUMLER.markalar[params.lang] },
    { bolum: BOLUMLER[UYGULAMA_ALANLARI_BOLUMU][params.lang] },
    { bolum: BOLUMLER['bilgi-merkezi'][params.lang] },
    ...sabit,
    ...hak,
  ]
}

export async function generateMetadata({ params }: KokParametreleri): Promise<Metadata> {
  const { lang, bolum } = await dilParams(params)
  if (dilMi(lang) && bolum === HARITA_BOLUMU) return sabitUstVerisi('site-haritasi', lang, sozluk(lang)['f.harita'])
  if (dilMi(lang) && bolum === HAK_BOLUMU) return sabitUstVerisi('hakkimizda', lang, sozluk(lang)['tx.hakB'])
  if (dilMi(lang) && markalarKokuMu(lang, bolum)) return markalarUstVerisi(lang)
  if (dilMi(lang) && uygulamaAlanlariKokuMu(lang, bolum)) return uygulamaAlanlariUstVerisi(lang)
  if (dilMi(lang) && bilgiMerkeziKokuMu(lang, bolum)) return bilgiMerkeziUstVerisi(lang)
  if (dilMi(lang) && bolum === BELGE_BOLUMU) return sabitUstVerisi('belgeler', lang, sozluk(lang)['ds.belgeler'])
  if (dilMi(lang) && bolum === ILET_BOLUMU) return sabitUstVerisi('iletisim', lang, sozluk(lang)['tx.e_iletisim'])
  if (dilMi(lang) && bolum === DESTEK_BOLUMU) return sabitUstVerisi('destek', lang, sozluk(lang)['ds.destek-baslik'])
  // KS-1: arama sonucu olmayan, sorguya bağlı sayfa; dizine girmez, bağlantılar izlenir.
  if (dilMi(lang) && bolum === KARS_BOLUMU) return { ...sabitUstVerisi('karsilastir', lang, sozluk(lang)['t.karsilastirma']), robots: { index: false, follow: true } }
  if (dilMi(lang) && bolum === HESAPLA_BOLUMU) return sabitUstVerisi('hesapla', lang, sozluk(lang)['t.hesapla'], sozluk(lang)['ds.hesapla-alt'])
  if (!dilMi(lang) || !urunlerKokuMu(lang, bolum)) return {}
  // Adresler rota tablosundan (kural 7: elle adres yazılmaz). Kök kaydı iki dilde de tabloda var (`kok.urunler`).
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('kok', 'urunler', dil)
    if (adres !== null) languages[dil] = adres
  }
  return { title: sozluk(lang)[BASLIK_ANAHTARLARI.urunler], alternates: { canonical: languages[lang], languages } }
}

/**
 * Katalog okuyan kök sayfalar (ürünler, markalar, uygulama alanları, bilgi merkezi, Hakkımızda). `dynamicParams = false` kalkınca bu sayfalar
 * ilk istekte çizilir; CI'ın tarayıcı işi sunucuyu sahte 127.0.0.1 adresiyle başlatır (`E2E_SAHTE_SUPABASE=1`) ve okuma ağa gidip 500 verirdi.
 * Eskiden bu ortamda sayfalar önceden üretilmediği için 404 alırdı: bu hâl korunur. Canlıda etkisiz: bayrak YETMEZ, adres de loopback olmalı
 * (`sahteOrtamBayragiVarMi`); okunamayan gerçek katalog hata verir ve sayfa önbelleğe girmez.
 */
function katalogOkuyanKokMu(lang: Dil, bolum: string): boolean {
  return bolum === HAK_BOLUMU || markalarKokuMu(lang, bolum) || uygulamaAlanlariKokuMu(lang, bolum) || bilgiMerkeziKokuMu(lang, bolum) || urunlerKokuMu(lang, bolum)
}

export default async function UrunlerKoku({ params }: KokParametreleri) {
  const { lang, bolum } = await dilParams(params)
  if (dilMi(lang) && katalogOkuyanKokMu(lang, bolum) && sahteOrtamBayragiVarMi() && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) notFound()
  if (dilMi(lang) && bolum === HARITA_BOLUMU) return siteHaritasiGovdesi(lang)
  if (dilMi(lang) && bolum === HAK_BOLUMU) return hakkimizdaGovdesi(lang)
  if (dilMi(lang) && markalarKokuMu(lang, bolum)) return markalarGovdesi(lang)
  if (dilMi(lang) && uygulamaAlanlariKokuMu(lang, bolum)) return uygulamaAlanlariGovdesi(lang)
  if (dilMi(lang) && bilgiMerkeziKokuMu(lang, bolum)) return bilgiMerkeziGovdesi(lang)
  // Katalog hazır değilse (ortam yok, derleme önizlemesi) Belgeler logosuz çizilir; hazırken okuma hatası yükselir (logosuz sayfa önbelleğe girmesin).
  if (dilMi(lang) && bolum === BELGE_BOLUMU) return belgelerGovdesi(lang, (await katalogHazirMi(KATALOG_HAZIRLIGI)) ? { markaLogolari: await belgeMarkaLogolari(() => MARKA_YUKLEYICILERI.markalar()) } : {})
  if (dilMi(lang) && bolum === HESAPLA_BOLUMU) return hesaplaGovdesi(lang)
  if (SAYFASIZ_BOLUMLER.includes(bolum)) notFound()
  if (dilMi(lang) && bolum === ILET_BOLUMU) return iletisimGovdesi(lang)
  if (dilMi(lang) && bolum === DESTEK_BOLUMU) return destekGovdesi(lang)
  if (dilMi(lang) && bolum === KARS_BOLUMU) return karsilastirGovdesi(lang)
  if (!dilMi(lang) || !urunlerKokuMu(lang, bolum)) {
    // Tanınmayan bölüm adı (ALT-375): `dynamicParams = false` kalktığı için bu istek artık ilk istekte çizilir; 404 yanıtı ISR önbelleğine
    // (bellek LRU'su) girmesin diye çizim dinamik yapılır (rastgele adresle önbellek şişirilemez).
    await connection()
    notFound()
  }
  // Seri kademesi (yan ağaç): marka sayfalarının önbellekli yükleyicileri (modeli olan seriler + marka adları); yeni okuma yok, hata yutulmaz.
  const gruplar = await kokGruplariYukle(lang)
  // Ürün bulucu (URN-314): okuma hatası yükselir; veri yoksa (null) bulucu çizilmez, grup kartları aynen kalır.
  return urunlerKokuGovdesi(lang, gruplar, await kokBulucuVerisi(lang, gruplar))
}
