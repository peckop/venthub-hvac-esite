import { notFound } from 'next/navigation'
import { IceAktarOlcumKutusu } from '@/components/panel/urunler/ice-aktar-olcum-kutusu'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { TUM_ANAHTARLAR } from '@/lib/panel/urunler/ice-aktar/metin'
import { adimOku, ORNEK_MEVCUT, ORNEK_SERILER, ORNEK_TEKNIK, ORNEK_TURLER, ornekIlkDurum } from '@/lib/panel-olcum/ice-aktar-ornek'

/**
 * Panel ölçüm yolu › Ürünler › İçe aktar kutusu (URN-408 ekran dilimi): kutu AÇIK, örnek katalog bağlamıyla; `?adim=onizleme|hata|bitti|temiz|ag` her durumu gerçek
 * dosya yüklemeden doğrudan gösterir (adımsız: boş kutu, gerçek CSV seçilebilir, yazma sahte). Kapı ilk iş (üretimde 404). Üretim kapısını (`panelKapisi`) İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

/** Ölçüm yolunda kutunun istediği sözlük anahtarları ("İçe aktar" düğmesi dahil). */
const ANAHTARLAR: readonly string[] = [...TUM_ANAHTARLAR, 'pu.ice']

export default async function PanelOlcumIceAktarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const kaynak: Readonly<Record<string, string>> = sozluk(lang)
  const metin: Record<string, string> = {}
  for (const anahtar of ANAHTARLAR) metin[anahtar] = kaynak[anahtar] ?? ''
  const adim = adimOku((await searchParams)?.adim)
  const ilkDurum = await ornekIlkDurum(adim)
  return <IceAktarOlcumKutusu dil={lang} metin={metin} ilkDurum={ilkDurum} mevcut={ORNEK_MEVCUT} seriler={ORNEK_SERILER} turler={ORNEK_TURLER} teknik={ORNEK_TEKNIK} />
}
