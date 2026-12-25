import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/kullanicilar/gorunum'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { KullanicilarGovdesi } from '../../../(panel)/panel/kullanicilar/govde'

/**
 * Panel ölçüm yolu › Kullanıcılar (STS-126, STS-128): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`), gerçek istemci fabrikasını, belirteç kimliğini
 * (`cagiranBilgisi`) ve sunucu eylemlerini (`eylemler.ts`) İÇE ALMAZ: kimlik sabit örnek oturumdur (firma sahibi), `eylemler` verilmez; rol değiştirme, toplu rol ve CSV
 * düğmeleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz. `?bos=1` boş okuma verir; `?s=` rol sekmesini seçer (yoksa üretimdeki gibi İLK sekme, Hepsi);
 * sekmeler ölçüm yolunda kalır (`taban`). Örnek veri yalnız kapıdan sonra dinamik içe alınır (üretim paketine girmez).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumKullanicilarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const { OLCUM_FIRMA_SAHIBI_OTURUMU } = await import('@/lib/panel-olcum/ornek-veri')
  const { bos, suzgec } = olcumSorgusu(await searchParams)
  const supabase = await panelOlcumIstemcisi(bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return KullanicilarGovdesi({ supabase, lang, suzgec: suzgecCoz(suzgec), taban: PANEL_OLCUM_KOKU, kim: OLCUM_FIRMA_SAHIBI_OTURUMU })
}
