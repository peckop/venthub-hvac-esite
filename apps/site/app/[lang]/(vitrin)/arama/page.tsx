import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil } from '@/lib/dil'
import { ARAMA_EN_AZ, aramaSayfasi, aramaSorgusu, aramaYap } from '@/lib/katalog/sayfa/arama'
import { ARAMA_YUKLEYICILERI } from '@/lib/katalog/sayfa/arama-yukleyiciler'
import { kategoriKartlari, modelSayisiHaritasi, type KategoriKarti } from '@/lib/katalog/sayfa/icerik'
import { LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { AramaGovdesi } from './_bilesen/arama-govdesi'

/**
 * Arama sonuç sayfası (URN-203 D2): `/tr/arama?q=…`, `/en/search?q=…` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`).
 * Sonuç isteğe göre değişir (`searchParams`), bu yüzden sayfa her istekte çizilir; veri yine önbellekli katalog yükleyicilerinden gelir
 * (etiketli, olay tazeler), yani istek başına DB sorgusu atılmaz. Arama sonucu arama motoruna girmez: sayfa noindex'tir (rota tablosu
 * `noindex: true`) ve canonical sorgusuzdur. Sorgu ve sayfa parametreleri temizlenir (`aramaSorgusu`, `aramaSayfasi`); kiracı sunucuda
 * sabittir ve istekten okunmaz. Fiyat okunmaz.
 */

type ArananOzellikler = {
  params: Promise<{ lang: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Rota tablosundan, karşılıklı: canonical bu dilin adresi (sorgusuz), hreflang iki dil. */
function adresler(dil: Dil): Pick<NonNullable<Metadata['alternates']>, 'canonical' | 'languages'> {
  const languages: Record<string, string> = {}
  for (const d of DILLER) {
    const adres = rotaAdresi('sabit', 'arama', d)
    if (adres !== null) languages[d] = adres
  }
  return { canonical: languages[dil], languages }
}

export async function generateMetadata({ params, searchParams }: ArananOzellikler): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  const s = sozluk(lang)
  const q = aramaSorgusu((await searchParams).q)
  // Kısa sorguda (gövdedeki `kisa` durumu: sade 2 harften az) gövde H1'i "Ne arıyorsunuz?"dur; sekme başlığı onunla tutarlı olur.
  // Sonuçsuz durumu burada bilinemez (metadata aramayı koşmaz, her arama tam katalog taraması): başlık sorguyu taşır, sayfa noindex.
  const kisa = Array.from(q.replace(/[^\p{L}\p{N}]/gu, '')).length < ARAMA_EN_AZ
  const baslik = kisa ? s['ds.ne-ariyorsunuz'] : s['ds.arama-sonuc-baslik'].split('{q}').join(q)
  return { title: baslik, robots: { index: false, follow: false }, alternates: adresler(lang) }
}

export default async function AramaRotasi({ params, searchParams }: ArananOzellikler) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  const sonuc = await aramaYap({ q: aramaSorgusu(sorgu.q), sayfa: aramaSayfasi(sorgu.sayfa), dil: lang }, ARAMA_YUKLEYICILERI)

  // Sonuçsuz sayfada ürün grupları önerilir (prototip C-2); öteki durumlarda ek okuma yapılmaz.
  let gruplar: KategoriKarti[] = []
  if (sonuc.durum === 'sonucsuz') {
    const [agac, sayimlar] = await Promise.all([LISTE_YUKLEYICILERI.kategoriAgaci(), LISTE_YUKLEYICILERI.modelSayilari()])
    gruplar = kategoriKartlari(agac, lang, modelSayisiHaritasi(sayimlar))
  }
  return <AramaGovdesi sonuc={sonuc} dil={lang} gruplar={gruplar} />
}
