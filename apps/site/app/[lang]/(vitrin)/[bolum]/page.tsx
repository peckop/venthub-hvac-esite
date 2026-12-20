import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { DILLER, dilMi } from '@/lib/dil'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { kategoriKartlari, modelSayisiHaritasi, urunlerKokuMu } from '@/lib/katalog/sayfa/icerik'
import { BASLIK_ANAHTARLARI, kartMetniDilden } from '@/lib/katalog/sayfa/metin'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { KategoriIzgarasi, SayfaKabi } from './_bilesen/liste-bolumleri'
import { siteHaritasiGovdesi } from './_bilesen/site-haritasi'

/**
 * Ürünler kökü: `/tr/urunler`, `/en/products` (URN-189, OPS-754). Kök kategorileri ve alt kategorilerini kart olarak verir;
 * menünün "Ürünler" bağlantısı buraya gelir. Bu segment YALNIZ ürünler bölümünü karşılar: `markalar`, `uygulama-alanlari`,
 * `bilgi-merkezi` kökleri kendi işleridir (URN-202, D4) ve burada 404'tür. Cetvel: rendering-cache-standard.md §1 (statik +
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

/**
 * Her dil için o dilin ürünler bölümü ve sabit site haritası. Katalog hazır değilse ürünler kökü üretilmez (derleme düşmez,
 * sayfa 404); site haritası yine üretilir (`dynamicParams=false`: burada olmayan adres kalıcı 404'tür).
 */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!dilMi(params.lang)) return []
  const sabit = HARITA_BOLUMU === undefined ? [] : [{ bolum: HARITA_BOLUMU }]
  if (!(await katalogHazirMi(KATALOG_HAZIRLIGI))) return sabit
  return [{ bolum: BOLUMLER.urunler[params.lang] }, ...sabit]
}

export async function generateMetadata({ params }: KokParametreleri): Promise<Metadata> {
  const { lang, bolum } = await params
  if (dilMi(lang) && bolum === HARITA_BOLUMU) {
    const languages: Record<string, string> = {}
    for (const dil of DILLER) {
      const adres = rotaAdresi('sabit', 'site-haritasi', dil)
      if (adres !== null) languages[dil] = adres
    }
    return { title: sozluk(lang)['f.harita'], alternates: { canonical: languages[lang], languages } }
  }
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
