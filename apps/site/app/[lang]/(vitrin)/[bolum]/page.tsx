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

/**
 * Ürünler kökü: `/tr/urunler`, `/en/products` (URN-189, OPS-754). Kök kategorileri ve alt kategorilerini kart olarak verir;
 * menünün "Ürünler" bağlantısı buraya gelir. Bu segment YALNIZ ürünler bölümünü karşılar: `markalar`, `uygulama-alanlari`,
 * `bilgi-merkezi` kökleri kendi işleridir (URN-202, D4) ve burada 404'tür. Cetvel: rendering-cache-standard.md §1 (statik +
 * ISR); tazeleme kategori ağacı yükleyicisinin `liste(kategori)` etiketi, `revalidate` 24 saatlik yedek ([slug] sayfasıyla aynı).
 * Statik: çerez, başlık ve `searchParams` okunmaz.
 */
export const revalidate = 86400

type KokParametreleri = { params: Promise<{ lang: string; bolum: string }> }

/** Her dil için tek adres: o dilin ürünler bölümü. Katalog hazır değilse boş liste (derleme düşmez, sayfa 404). */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!dilMi(params.lang)) return []
  if (!(await katalogHazirMi(KATALOG_HAZIRLIGI))) return []
  return [{ bolum: BOLUMLER.urunler[params.lang] }]
}

export async function generateMetadata({ params }: KokParametreleri): Promise<Metadata> {
  const { lang, bolum } = await params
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
