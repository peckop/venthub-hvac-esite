import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil } from '@/lib/dil'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { kategoriKartlari, modelSayisiHaritasi, urunlerKokuMu } from '@/lib/katalog/sayfa/icerik'
import { markalarKokuMu } from '@/lib/katalog/sayfa/marka'
import { BASLIK_ANAHTARLARI, kartMetniDilden } from '@/lib/katalog/sayfa/metin'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { hakkimizdaGovdesi } from './_bilesen/hakkimizda'
import { destekGovdesi } from './_bilesen/destek'
import { iletisimGovdesi } from './_bilesen/iletisim'
import { KategoriIzgarasi, SayfaKabi } from './_bilesen/liste-bolumleri'
import { markalarGovdesi } from './_bilesen/markalar-govdesi'
import { siteHaritasiGovdesi } from './_bilesen/site-haritasi'

/**
 * Ürünler kökü: `/tr/urunler`, `/en/products` (URN-189, OPS-754). Kök kategorileri ve alt kategorilerini kart olarak verir;
 * menünün "Ürünler" bağlantısı buraya gelir. Tek parçalı adresler: ürünler kökü, marka listesi (`/tr/markalar`, `/en/brands`, URN-202),
 * Hakkımızda ve site haritası; `uygulama-alanlari` ve `bilgi-merkezi` kökleri kendi işleridir (D4) ve burada 404'tür. Cetvel: rendering-cache-standard.md §1 (statik +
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

/** Sabit sayfa: Destek (URN-241); adres kuralı aynı (`/en/support` içeride bu segmente yazılır). */
const DESTEK_BOLUMU = rotaAdresi('sabit', 'destek', 'tr')?.split('/').pop()

/** Sabit sayfanın üst verisi: canonical ve hreflang rota tablosundan, karşılıklı. */
function sabitUstVerisi(kimlik: string, lang: Dil, title: string): Metadata {
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('sabit', kimlik, dil)
    if (adres !== null) languages[dil] = adres
  }
  return { title, alternates: { canonical: languages[lang], languages } }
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

/** Bu rota ilk istekte üretilmez: listede olmayan bölüm adı statik 404 (URN-248; önbellek girdisi açılmasın). */
export const dynamicParams = false

/**
 * Her dil için o dilin ürünler bölümü, Hakkımızda ve sabit site haritası. Katalog hazır değilse ürünler kökü ve sayıları
 * katalogdan gelen Hakkımızda üretilmez (derleme düşmez, sayfa 404); site haritası yine üretilir (`dynamicParams=false`: burada olmayan adres kalıcı 404'tür).
 */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!dilMi(params.lang)) return []
  const sabit = [HARITA_BOLUMU, ILET_BOLUMU, DESTEK_BOLUMU].flatMap((bolum) => (bolum === undefined ? [] : [{ bolum }]))
  if (!(await katalogHazirMi(KATALOG_HAZIRLIGI))) return sabit
  const hak = HAK_BOLUMU === undefined ? [] : [{ bolum: HAK_BOLUMU }]
  return [{ bolum: BOLUMLER.urunler[params.lang] }, { bolum: BOLUMLER.markalar[params.lang] }, ...sabit, ...hak]
}

export async function generateMetadata({ params }: KokParametreleri): Promise<Metadata> {
  const { lang, bolum } = await params
  if (dilMi(lang) && bolum === HARITA_BOLUMU) return sabitUstVerisi('site-haritasi', lang, sozluk(lang)['f.harita'])
  if (dilMi(lang) && bolum === HAK_BOLUMU) return sabitUstVerisi('hakkimizda', lang, sozluk(lang)['tx.hakB'])
  if (dilMi(lang) && markalarKokuMu(lang, bolum)) return markalarUstVerisi(lang)
  if (dilMi(lang) && bolum === ILET_BOLUMU) return sabitUstVerisi('iletisim', lang, sozluk(lang)['tx.e_iletisim'])
  if (dilMi(lang) && bolum === DESTEK_BOLUMU) return sabitUstVerisi('destek', lang, sozluk(lang)['ds.destek-baslik'])
  if (!dilMi(lang) || !urunlerKokuMu(lang, bolum)) return {}
  // Adresler rota tablosundan (kural 7: elle adres yazılmaz). Kök kaydı iki dilde de tabloda var (`kok.urunler`).
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = rotaAdresi('kok', 'urunler', dil)
    if (adres !== null) languages[dil] = adres
  }
  return { title: sozluk(lang)[BASLIK_ANAHTARLARI.urunler], alternates: { canonical: languages[lang], languages } }
}

export default async function UrunlerKoku({ params }: KokParametreleri) {
  const { lang, bolum } = await params
  if (dilMi(lang) && bolum === HARITA_BOLUMU) return siteHaritasiGovdesi(lang)
  if (dilMi(lang) && bolum === HAK_BOLUMU) return hakkimizdaGovdesi(lang)
  if (dilMi(lang) && markalarKokuMu(lang, bolum)) return markalarGovdesi(lang)
  if (dilMi(lang) && bolum === ILET_BOLUMU) return iletisimGovdesi(lang)
  if (dilMi(lang) && bolum === DESTEK_BOLUMU) return destekGovdesi(lang)
  if (!dilMi(lang) || !urunlerKokuMu(lang, bolum)) notFound()
  const s = sozluk(lang)
  const [agac, sayimlar] = await Promise.all([LISTE_YUKLEYICILERI.kategoriAgaci(), LISTE_YUKLEYICILERI.modelSayilari()])
  const kartlar = kategoriKartlari(agac, lang, modelSayisiHaritasi(sayimlar))
  return (
    <SayfaKabi tur="kok">
      <PageTitle baslik={s[BASLIK_ANAHTARLARI.urunler]} />
      <KategoriIzgarasi kartlar={kartlar} baslik={s['t.kategoriler']} dil={lang} metin={kartMetniDilden(lang)} />
    </SayfaKabi>
  )
}
