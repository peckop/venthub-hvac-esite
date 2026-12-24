import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sepetMetniDilden } from '@/components/sepet/dilden-metin'
import { SepetGovdesi } from '@/components/sepet/sepet-govdesi'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, dilParams, type Dil } from '@/lib/dil'
import { satisKipiYukle } from '@/lib/kip/satis-kipi'
import { rotaAdresi } from '@/lib/rota'

/**
 * Sepet (URN-353, şartname SE-1..SE-22): `/tr/sepet`, `/en/cart` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`; rota tablosu `sepet`:
 * noindex). Sayfa kişiye özel veri taşımaz (statik + ISR): sepet kabuğun teklif listesidir ve tarayıcıdadır (`KabukListeBaglam`); sunucuda yalnız
 * sözlük metni, adresler ve SATIŞ KİPİ çözülür. Cetvel: rendering-cache-standard.md §1.
 *
 * KİP: `satisKipiYukle()` (tek okuma noktası, etiketli kalıcı önbellek, hata ve belirsizlikte TEKLİF). Bugün kip kapalıdır: sayfa "Teklif listesi"
 * olarak çizilir ve ana düğme "Teklif iste"dir. Satış kipi hâli (başlık "Sepet", "Siparişi tamamla →") yalnız kip AÇIKKEN çizilir; `?kip=` gibi bir
 * sorgu sunucuda okunmaz ve satışı AÇAMAZ (ISR'yi bozar, karar yalnız bu okumadan gelir).
 *
 * ⛔ GERÇEK PARA YOK: bu sayfa ödeme isteği, sipariş ya da tahsilat üretmez. "Siparişi tamamla" yalnız ödeme sayfasına bağlantıdır (ödeme sayfası ayrı dilimdir;
 * bağlantı hedefi rota tablosundan okunur) ve yalnız satış kipi açıkken çizilir. Fiyat kaynağı bağlı değil: kalemler "Fiyat sorulur" der (bkz. `SepetGovdesi`).
 */
export const revalidate = 86400

type Ozellikler = { params: Promise<{ lang: string }> }

function adresler(dil: Dil): Pick<NonNullable<Metadata['alternates']>, 'canonical' | 'languages'> {
  const languages: Record<string, string> = {}
  for (const d of DILLER) {
    const adres = rotaAdresi('sabit', 'sepet', d)
    if (adres !== null) languages[d] = adres
  }
  return { canonical: languages[dil], languages }
}

export async function generateMetadata({ params }: Ozellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  const kip = await satisKipiYukle()
  return { title: sozluk(lang)[kip.acik ? 'sp.baslik' : 'sp.baslik-teklif'], robots: { index: false, follow: false }, alternates: adresler(lang) }
}

export default async function SepetRotasi({ params }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const kip = await satisKipiYukle()
  return (
    <SepetGovdesi
      kip={kip.acik ? 'satis' : 'teklif'}
      dil={lang}
      metin={sepetMetniDilden(lang)}
      adresler={{
        anasayfa: `/${lang}`,
        urunler: rotaAdresi('kok', 'urunler', lang) ?? `/${lang}`,
        teklifIste: rotaAdresi('sabit', 'teklif-iste', lang) ?? `/${lang}`,
        odeme: rotaAdresi('sabit', 'odeme', lang),
      }}
    />
  )
}
