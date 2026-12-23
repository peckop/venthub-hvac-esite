import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { redMetniDilden } from '@/components/odeme/dilden-metin'
import { OdemeBasarisizGovdesi } from '@/components/odeme/odeme-reddi'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, dilParams, type Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * Ödeme sonucu (URN-353, şartname OB-0..OB-8): `/tr/odeme/sonuc`, `/en/checkout/result` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`;
 * rota tablosu `odeme-sonuc`: noindex, site haritasında yok). Ödeme kuruluşunun dönüş adresidir; sonuç sorguda gelir (`?durum=basarisiz`), bu yüzden
 * sayfa her istekte çizilir (`searchParams`). Canonical ve hreflang sorgusuzdur.
 *
 * YALNIZ `durum=basarisiz` ekran çizer: "Ödeme tamamlanamadı", sipariş OLUŞMADI mesajı (sabit metin; sipariş numarası, tutar ya da kuruluş yanıtı
 * gösterilmez, sorgudaki `siparis` hiçbir yere basılmaz). Başarılı dönüş ekranı (Onay adımı, OD-34) sipariş yazan uca bağlıdır ve henüz YOKTUR;
 * `durum=basarili`, eksik ya da tanınmayan değer ödeme sayfasına YÖNLENİR: sipariş alınmış gibi hiçbir şey gösterilmez (fail-closed).
 *
 * ⛔ GERÇEK PARA YOK: bu sayfa ödeme sorgulamaz, sipariş durumu okumaz ya da yazmaz; `lib/odeme/*` içe alınmaz, ağ çağrısı yoktur.
 */

type Ozellikler = {
  params: Promise<{ lang: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function adresler(dil: Dil): Pick<NonNullable<Metadata['alternates']>, 'canonical' | 'languages'> {
  const languages: Record<string, string> = {}
  for (const d of DILLER) {
    const adres = rotaAdresi('sabit', 'odeme-sonuc', d)
    if (adres !== null) languages[d] = adres
  }
  return { canonical: languages[dil], languages }
}

export async function generateMetadata({ params }: Pick<Ozellikler, 'params'>): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['ck.baslik'], robots: { index: false, follow: false }, alternates: adresler(lang) }
}

export default async function OdemeSonucRotasi({ params, searchParams }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const odeme = rotaAdresi('sabit', 'odeme', lang) ?? `/${lang}`
  const { durum } = await searchParams
  if (durum !== 'basarisiz') redirect(odeme)
  return (
    <OdemeBasarisizGovdesi
      dil={lang}
      metin={redMetniDilden(lang)}
      adresler={{ anasayfa: `/${lang}`, odeme, destek: rotaAdresi('sabit', 'destek', lang) ?? `/${lang}` }}
    />
  )
}
