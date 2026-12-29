import { notFound } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import type { GarantiBosDurumu } from '@/components/hesap/garanti-tablosu'
import { IadeServis } from '@/components/hesap/iade-servis'
import { dilMi } from '@/lib/dil'
import { IADE_ORNEK_SIPARISLERI, IADE_ORNEKLERI, SERVIS_ORNEK_ADRESLERI } from '@/lib/hesap-olcum/olcum-ornek'

/**
 * Hesabım ölçüm yolu › Garantili ürünlerim, BOŞ durum (STS-58, IS-13): `?v=bos` (eşleşti, cihaz yok; varsayılan) · `?v=cari` (müşteri kaydıyla eşleşmedi) ·
 * `?v=giris` (oturumsuz). Sekme doğrudan açılır; satır verilmez. Kapı ilk iş (üretimde 404).
 */
export const dynamic = 'force-dynamic'

const VARYANT: Readonly<Record<string, GarantiBosDurumu>> = { bos: 'bos', cari: 'cari-yok', giris: 'giris-yok' }

export default async function HesapOlcumGarantiBos({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const v = (await searchParams)?.v
  const durum = typeof v === 'string' ? (VARYANT[v] ?? 'bos') : 'bos'
  return (
    <IadeServis
      metin={hesapMetniDilden(lang)}
      karsilama="Merhaba, Örnek Müşteri"
      dil={lang}
      adresler={SERVIS_ORNEK_ADRESLERI}
      iadeler={IADE_ORNEKLERI}
      siparisler={IADE_ORNEK_SIPARISLERI}
      baslangicSuzgec="garanti"
      garantiBos={durum}
    />
  )
}
