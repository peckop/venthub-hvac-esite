import { notFound } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { Siparisler } from '@/components/hesap/siparisler'
import { dilMi } from '@/lib/dil'
import { siparisOrnekleri } from '@/lib/hesap-olcum/olcum-ornek'

/**
 * Hesabım ölçüm yolu › Siparişlerim (STS-58, HT-16): ilk sipariş AÇIK. `?fatura=1` örnek https fatura bağlantısı verir ("Faturayı indir" çizilir), `?fatura=0`
 * (varsayılan) vermez (düğme çizilmez). Kapı ilk iş (üretimde 404).
 */
export const dynamic = 'force-dynamic'

export default async function HesapOlcumSiparisler({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const fatura = (await searchParams)?.fatura === '1'
  return (
    <Siparisler
      metin={hesapMetniDilden(lang)}
      dil={lang}
      siparisler={{ tur: 'tamam', siparisler: siparisOrnekleri(fatura), toplam: 1 }}
      urunlerHref={`/${lang}/urunler`}
      destekHref={`/${lang}/destek`}
      ilkAcik
    />
  )
}
