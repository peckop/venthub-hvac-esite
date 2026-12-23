import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, type Dil, dilParams } from '@/lib/dil'
import { aramaSayfasi, aramaSorgusu, aramaSuzgecDegeri, aramaYap, type AramaSonucu } from '@/lib/katalog/sayfa/arama'
import { ARAMA_YUKLEYICILERI } from '@/lib/katalog/sayfa/arama-yukleyiciler'
import { kategoriKartlari, modelSayisiHaritasi, type KategoriKarti } from '@/lib/katalog/sayfa/icerik'
import { LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { AramaGovdesi } from './_bilesen/arama-govdesi'

/**
 * Arama sonuç sayfası (URN-203 D2): `/tr/arama?q=…`, `/en/search?q=…` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`).
 * Sonuç isteğe göre değişir (`searchParams`), bu yüzden sayfa her istekte çizilir; veri yine önbellekli katalog yükleyicilerinden gelir
 * (etiketli, olay tazeler), yani istek başına DB sorgusu atılmaz. Arama sonucu arama motoruna girmez: sayfa noindex'tir (rota tablosu
 * `noindex: true`) ve canonical sorgusuzdur. Sorgu, sayfa ve süzgeç (`tur`, `marka`) parametreleri temizlenir (`aramaSorgusu`,
 * `aramaSayfasi`, `aramaSuzgecDegeri`); kiracı sunucuda sabittir ve istekten okunmaz. Fiyat okunmaz.
 *
 * Sekme başlığı (AR-6, AR-38) gövdenin H1'iyle aynı kaynaktan gelir: aynı isteğin tek aramasını `generateMetadata` ile gövde paylaşır
 * (`cache`), yani başlık sonuç/sonuçsuz/boş durumunu bilir ve ek tarama yapılmaz.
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

/** Aynı istekte `generateMetadata` ve gövde için tek arama (anahtar ilkel değerlerdir). */
const aramaGetir = cache(
  async (q: string, sayfa: number, dil: Dil, tur: string | null, marka: string | null): Promise<AramaSonucu> =>
    aramaYap({ q, sayfa, dil, tur, marka }, ARAMA_YUKLEYICILERI),
)

const istek = (sorgu: Record<string, string | string[] | undefined>, dil: Dil) =>
  aramaGetir(aramaSorgusu(sorgu.q), aramaSayfasi(sorgu.sayfa), dil, aramaSuzgecDegeri(sorgu.tur), aramaSuzgecDegeri(sorgu.marka))

export async function generateMetadata({ params, searchParams }: ArananOzellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  const s = sozluk(lang)
  const sonuc = await istek(await searchParams, lang)
  const baslik =
    sonuc.durum === 'bos' ? s['ds.ne-ariyorsunuz'] : (sonuc.durum === 'sonucsuz' ? s['ds.arama-yok-baslik'] : s['ds.arama-sonuc-baslik']).split('{q}').join(sonuc.q)
  return { title: baslik, robots: { index: false, follow: false }, alternates: adresler(lang) }
}

export default async function AramaRotasi({ params, searchParams }: ArananOzellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const sonuc = await istek(await searchParams, lang)

  // Sonuçsuz sayfada ürün grupları önerilir (prototip C-2); öteki durumlarda ek okuma yapılmaz.
  let gruplar: KategoriKarti[] = []
  if (sonuc.durum === 'sonucsuz') {
    const [agac, sayimlar] = await Promise.all([LISTE_YUKLEYICILERI.kategoriAgaci(), LISTE_YUKLEYICILERI.modelSayilari()])
    gruplar = kategoriKartlari(agac, lang, modelSayisiHaritasi(sayimlar))
  }
  return <AramaGovdesi sonuc={sonuc} dil={lang} gruplar={gruplar} />
}
