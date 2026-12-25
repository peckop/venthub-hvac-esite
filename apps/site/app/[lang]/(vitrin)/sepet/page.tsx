import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sepetMetniDilden } from '@/components/sepet/dilden-metin'
import { SepetGovdesi } from '@/components/sepet/sepet-govdesi'
import { sozluk } from '@/i18n'
import { dilMi, dilParams } from '@/lib/dil'
import { teklifSkulariYukle } from '@/lib/katalog/sayfa/teklif-skulari'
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

/**
 * Sayfanın kipi ve teklif kalemleri. Satış kipinde teklif bayraklı kalemler (`katalog_model.teklif_modu`, STS-103) ayrı "Teklif listesi" bölümüne düşer;
 * bu küme okunamazsa sayfa TEKLİF kipinde çizilir (bilinmeyen kalem sepete düşmez, satışı açmayan yön güvenlidir). Teklif kipinde küme okunmaz.
 */
async function sepetHali(): Promise<{ kip: 'teklif' | 'satis'; teklifSkulari?: ReadonlySet<string> }> {
  const kip = await satisKipiYukle()
  if (!kip.acik) return { kip: 'teklif' }
  const skular = await teklifSkulariYukle()
  return skular === null ? { kip: 'teklif' } : { kip: 'satis', teklifSkulari: new Set(skular) }
}

type Ozellikler = { params: Promise<{ lang: string }> }


export async function generateMetadata({ params }: Ozellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  const { kip } = await sepetHali()
  return { title: sozluk(lang)[kip === 'satis' ? 'sp.baslik' : 'sp.baslik-teklif'], robots: { index: false, follow: false } }
}

export default async function SepetRotasi({ params }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const { kip, teklifSkulari } = await sepetHali()
  return (
    <SepetGovdesi
      kip={kip}
      {...(teklifSkulari ? { teklifSkulari } : {})}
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
