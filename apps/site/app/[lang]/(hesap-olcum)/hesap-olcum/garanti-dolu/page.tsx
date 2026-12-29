import { notFound } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { bugunTarihi } from '@/components/hesap/garanti-tablosu'
import { IadeServis } from '@/components/hesap/iade-servis'
import { dilMi } from '@/lib/dil'
import { garantiOrnekleri, IADE_ORNEK_SIPARISLERI, IADE_ORNEKLERI, SERVIS_ORNEK_ADRESLERI } from '@/lib/hesap-olcum/olcum-ornek'

/**
 * Hesabım ölçüm yolu › Garantili ürünlerim, DOLU tablo (STS-58, IS-13): üç örnek cihaz (30 gün kala = kırmızı vurgu, 121 gün kala, dolmuş). Garantinin gerçek
 * veri kaynağı yoktur; satırlar yalnız bu ölçüm yolunda verilir. Kapı ilk iş (üretimde 404).
 */
export const dynamic = 'force-dynamic'

export default async function HesapOlcumGarantiDolu({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const bugun = bugunTarihi()
  return (
    <IadeServis
      metin={hesapMetniDilden(lang)}
      karsilama="Merhaba, Örnek Müşteri"
      dil={lang}
      adresler={SERVIS_ORNEK_ADRESLERI}
      iadeler={IADE_ORNEKLERI}
      siparisler={IADE_ORNEK_SIPARISLERI}
      baslangicSuzgec="garanti"
      garantiler={garantiOrnekleri(bugun)}
      bugun={bugun}
    />
  )
}
