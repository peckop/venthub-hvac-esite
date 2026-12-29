import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { UrunKartiSayfaGovdesi } from '../../../../(panel)/panel/urunler/[kod]/govde'

/**
 * Panel ölçüm yolu › Ürün kartı (URN-404): üretim sayfasının AYNI gövdesi (`(panel)/panel/urunler/[kod]/govde.tsx`: kırıntı, kart kabuğu, sekmeler, sağ kutu, fotoğraf önizlemesi),
 * sabit örnek veriyle (`lib/panel-olcum/ornek-urun-karti.ts`). Adres: `/<dil>/panel-olcum/urunler/<SKU>` (dolu: `ORNEK-A1-125` elle eklenen, `ORNEK-A1-100` merkezi katalog) ve
 * `/<dil>/panel-olcum/urunler/yeni` (boş yeni ürün formu). `?bos=1`: kayıt VAR ama görseli ve ilişkisi YOK hâli; `?zor=1`: ORNEK-A1-125'in dolu hâli (varsayılan prototip hâli: fotoğrafsız, tür seçili değil, teknik değer yok); olmayan SKU 404'tür. Kapı ilk iş (üretimde 404); kilitler açıksa sahte SALT OKUNUR istemci
 * ve yazmayan eylemler (`lib/panel-olcum/urun-karti-eylem.ts`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUrunKartiSayfasi({ params, searchParams }: { params: Promise<{ lang: string; kod: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { olcumKaydetUrun, olcumEkleUrun } = await import('@/lib/panel-olcum/urun-karti-eylem')
  const { lang, kod } = await params
  if (!dilMi(lang)) notFound()
  const adresSorgusu = await searchParams
  const { bos, zor } = olcumSorgusu(adresSorgusu)
  const supabase = await kartIstemcisi(bos, zor)
  // Ölçüm ek verisi (prototip değerleri) yalnız burada verilir; `?bos=1` kayıtsız/boş hâlidir, ek veri taşımaz.
  const { prototipOlcumEki } = await import('@/lib/panel-olcum/ornek-urun-karti')
  const { urunKartiMetniDilden } = await import('../../../../(panel)/panel/urunler/[kod]/metin-dilden')
  const olcumEk = bos ? undefined : prototipOlcumEki(kodCoz(kod), urunKartiMetniDilden(lang), zor)
  return UrunKartiSayfaGovdesi({ supabase, lang, kod, sorgu: adresSorgusu, eylemler: { kaydet: olcumKaydetUrun, ekle: olcumEkleUrun }, taban: PANEL_OLCUM_KOKU, olcumEk })
}

/** Adres parçası kodlu olabilir; bozuk kodlama ham hâliyle kalır. */
function kodCoz(ham: string): string {
  try {
    return decodeURIComponent(ham)
  } catch {
    return ham
  }
}

/**
 * Kart ölçümünün istemcisi (kapı çağıran tarafından zaten geçilmiştir): ortak ölçüm verisi + prototip eşdeğeri AVE-13034 (`urunKartiOlcumVerisi`). `?bos=1`: kayıt VAR ama görsel ve ilişki YOK
 * (`urunKartiBosVerisi`); veri bu iki durumda da ürünler ve görseller ekranlarının ortak verisinden ayrı kurulur.
 */
async function kartIstemcisi(bos: boolean, zor: boolean) {
  const { PANEL_OLCUM_VERISI } = await import('@/lib/panel-olcum/ornek-veri')
  const { urunKartiBosVerisi, urunKartiOlcumVerisi, urunKartiPrototipHali } = await import('@/lib/panel-olcum/ornek-urun-karti')
  const { sahtePanelIstemcisi } = await import('@/lib/panel-olcum/sahte-istemci')
  // URN-425: ORNEK-A1-125 varsayılan olarak prototipteki kayıtla aynıdır (fotoğrafsız, tür seçili değil, teknik değer yok); dolu hâl `?zor=1`.
  const dolu = urunKartiOlcumVerisi(PANEL_OLCUM_VERISI)
  const veri = zor ? dolu : urunKartiPrototipHali(dolu)
  return sahtePanelIstemcisi(bos ? urunKartiBosVerisi(veri) : veri)
}
