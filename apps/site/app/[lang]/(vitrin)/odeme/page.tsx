import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { odemeMetniDilden } from '@/components/odeme/dilden-metin'
import { OdemeGovdesi } from '@/components/odeme/odeme-govdesi'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, dilParams, type Dil } from '@/lib/dil'
import { satisKipiYukle } from '@/lib/kip/satis-kipi'
import { rotaAdresi } from '@/lib/rota'

/**
 * Ödeme (URN-353, şartname OD-1..OD-34): `/tr/odeme`, `/en/checkout` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`; rota tablosu `odeme`:
 * noindex, site haritasında yok). Sayfa kişiye özel veri taşımaz (statik + ISR): sepet kabuğun teklif listesidir ve tarayıcıdadır (`KabukListeBaglam`);
 * sunucuda yalnız sözlük metni, adresler ve SATIŞ KİPİ çözülür. Cetvel: rendering-cache-standard.md §1.
 *
 * KİP: `satisKipiYukle()` (tek okuma noktası, hata ve belirsizlikte TEKLİF). Bugün kip kapalıdır: sayfa yalnız "teklifle çalışıyoruz" iletisini çizer;
 * dört adımlı form yalnız kip AÇIKKEN çizilir. `?kip=` gibi bir sorgu sunucuda okunmaz ve satışı AÇAMAZ (ISR'yi bozar, karar yalnız bu okumadan gelir).
 *
 * ⛔ GERÇEK PARA YOK: bu sayfa ödeme isteği, sipariş ya da tahsilat üretmez. `OdemeGovdesi`'ne `onGonder` VERİLMEZ: form hiçbir koşulda gönderilemez
 * ("Gönderim henüz açık değil"); `lib/odeme/*` içe alınmaz, ağ çağrısı yoktur. Gönderim ucu ayrı dilimdir ve bu dosyaya orada bağlanır.
 * Yasal metin adresleri (ön bilgilendirme, mesafeli satış), giriş ve destek rota tablosundan okunur; sabit yazılmaz.
 */
export const revalidate = 86400

type Ozellikler = { params: Promise<{ lang: string }> }

function adresler(dil: Dil): Pick<NonNullable<Metadata['alternates']>, 'canonical' | 'languages'> {
  const languages: Record<string, string> = {}
  for (const d of DILLER) {
    const adres = rotaAdresi('sabit', 'odeme', d)
    if (adres !== null) languages[d] = adres
  }
  return { canonical: languages[dil], languages }
}

export async function generateMetadata({ params }: Ozellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['ck.baslik'], robots: { index: false, follow: false }, alternates: adresler(lang) }
}

export default async function OdemeRotasi({ params }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const kip = await satisKipiYukle()
  return (
    <OdemeGovdesi
      kip={kip.acik ? 'satis' : 'teklif'}
      dil={lang}
      metin={odemeMetniDilden(lang)}
      adresler={{
        anasayfa: `/${lang}`,
        urunler: rotaAdresi('kok', 'urunler', lang) ?? `/${lang}`,
        giris: rotaAdresi('sabit', 'giris', lang),
        onBilgi: rotaAdresi('sabit', 'yasal-onbilgi', lang),
        mesafeli: rotaAdresi('sabit', 'yasal-mesafeli', lang),
        destek: rotaAdresi('sabit', 'destek', lang) ?? `/${lang}`,
      }}
    />
  )
}
