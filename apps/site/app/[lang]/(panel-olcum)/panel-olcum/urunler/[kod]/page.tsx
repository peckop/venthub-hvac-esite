import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { UrunKartiSayfaGovdesi } from '../../../../(panel)/panel/urunler/[kod]/govde'

/**
 * Panel ölçüm yolu › Ürün kartı (URN-404): üretim sayfasının AYNI gövdesi (`(panel)/panel/urunler/[kod]/govde.tsx`: kırıntı, kart kabuğu, sekmeler, sağ kutu, fotoğraf önizlemesi),
 * sabit örnek veriyle (`lib/panel-olcum/ornek-urun-karti.ts`). Adres: `/<dil>/panel-olcum/urunler/<SKU>` (dolu: `ORNEK-A1-125` elle eklenen, `ORNEK-A1-100` merkezi katalog) ve
 * `/<dil>/panel-olcum/urunler/yeni` (boş yeni ürün formu). `?bos=1`: kayıt VAR ama görseli ve ilişkisi YOK hâli; olmayan SKU 404'tür. Kapı ilk iş (üretimde 404); kilitler açıksa sahte SALT OKUNUR istemci
 * ve yazmayan eylemler (`lib/panel-olcum/urun-karti-eylem.ts`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUrunKartiSayfasi({ params, searchParams }: { params: Promise<{ lang: string; kod: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const { olcumKaydetUrun, olcumEkleUrun } = await import('@/lib/panel-olcum/urun-karti-eylem')
  const { lang, kod } = await params
  if (!dilMi(lang)) notFound()
  const adresSorgusu = await searchParams
  const supabase = olcumSorgusu(adresSorgusu).bos ? await bosKartIstemcisi() : await panelOlcumIstemcisi()
  return UrunKartiSayfaGovdesi({ supabase, lang, kod, sorgu: adresSorgusu, eylemler: { kaydet: olcumKaydetUrun, ekle: olcumEkleUrun }, taban: PANEL_OLCUM_KOKU })
}

/** `?bos=1`: boş ölçüm verisinin üstünde kart kaydı kalır, görsel ve ilişki boşalır (kapı çağıran tarafından zaten geçilmiştir). */
async function bosKartIstemcisi() {
  const { PANEL_OLCUM_BOS_VERISI } = await import('@/lib/panel-olcum/ornek-veri')
  const { urunKartiBosVerisi } = await import('@/lib/panel-olcum/ornek-urun-karti')
  const { sahtePanelIstemcisi } = await import('@/lib/panel-olcum/sahte-istemci')
  return sahtePanelIstemcisi(urunKartiBosVerisi(PANEL_OLCUM_BOS_VERISI))
}
