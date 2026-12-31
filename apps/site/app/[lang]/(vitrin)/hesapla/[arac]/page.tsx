import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { dilMi, dilParams } from '@/lib/dil'
import { aracKaydi } from '@/lib/hesaplayici/araclar'
import { aracYolParcalari, aracYolParcasindan } from '@/lib/hesaplayici/hesapla-hedefi'
import { dilAlternatifleriKur } from '@/lib/katalog/sayfa/dil-alternatifleri'
import { rotaAdresi } from '@/lib/rota'
import { hesaplaAracGovdesi, hesaplaAracMetinleri } from '../../[bolum]/_bilesen/hesapla'
import { hesaplaOtoparkGovdesi } from '../../[bolum]/_bilesen/hesapla-otopark'

/**
 * Hesapla araç sayfası (TSR-331; şartname HS3-3, HS3-4, HS3-13…HS3-15): `/tr/hesapla/oda-icin-fan`, `/tr/hesapla/hava-perdesi`, `/tr/hesapla/jet-fan`, `/tr/hesapla/otopark` (TSR-332) ve EN eşleri
 * (`/en/calculate/room-fan` …; içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`). Yol parçası araç kimliğine rota tablosundan çözülür; bilinmeyen araç 404.
 * Statik/ISR: çerez, başlık ve `searchParams` okunmaz; adres parametreleri (`mekan`, `alan`, `detay` …) istemcide ilk yüklemede okunur (HS3-7).
 * Canonical ve hreflang her aracın KENDİ adresidir, sorgusuz (HS3-13, HS3-14). Giriş ekranı `[bolum]/page.tsx` içindedir.
 */
export const revalidate = 86400

type AracParametreleri = { params: Promise<{ lang: string; arac: string }> }

export function generateStaticParams(): { arac: string }[] {
  return aracYolParcalari().map((arac) => ({ arac }))
}

export async function generateMetadata({ params }: AracParametreleri): Promise<Metadata> {
  const { lang, arac: parca } = await dilParams(params)
  const arac = aracYolParcasindan(parca)
  if (!dilMi(lang) || arac === null) return {}
  const { baslik, aciklama } = hesaplaAracMetinleri(lang, arac)
  const kimlik = aracKaydi(arac).adresKimligi
  return { title: baslik, description: aciklama, alternates: dilAlternatifleriKur((dil) => rotaAdresi('sabit', kimlik, dil), lang) }
}

export default async function HesaplaAracSayfasi({ params }: AracParametreleri) {
  const { lang, arac: parca } = await dilParams(params)
  const arac = aracYolParcasindan(parca)
  if (!dilMi(lang) || arac === null) notFound()
  return arac === 'otopark' ? hesaplaOtoparkGovdesi(lang) : hesaplaAracGovdesi(lang, arac)
}
