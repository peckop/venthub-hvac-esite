import { notFound } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { IadeServis } from '@/components/hesap/iade-servis'
import { dilMi } from '@/lib/dil'
import { IADE_ORNEK_SIPARISLERI, IADE_ORNEKLERI, SERVIS_ORNEK_ADRESLERI } from '@/lib/hesap-olcum/olcum-ornek'

/** Hesabım ölçüm yolu › İade ve servis (STS-58): sekmeler varsayılan (Hepsi) açılır; örnek iade kayıtları. Kapı ilk iş (üretimde 404). */
export const dynamic = 'force-dynamic'

export default async function HesapOlcumIadeServis({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return (
    <IadeServis
      metin={hesapMetniDilden(lang)}
      karsilama="Merhaba, Örnek Müşteri"
      dil={lang}
      adresler={SERVIS_ORNEK_ADRESLERI}
      iadeler={IADE_ORNEKLERI}
      siparisler={IADE_ORNEK_SIPARISLERI}
    />
  )
}
