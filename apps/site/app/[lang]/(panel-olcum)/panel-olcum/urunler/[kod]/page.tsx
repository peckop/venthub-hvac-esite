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
  const { olcumKaydetUrun, olcumEkleUrun, olcumSeriEkle } = await import('@/lib/panel-olcum/urun-karti-eylem')
  const { lang, kod } = await params
  if (!dilMi(lang)) notFound()
  const adresSorgusu = await searchParams
  const { bos, yeniSeri } = olcumSorgusu(adresSorgusu)
  const supabase = await kartIstemcisi(bos)
  // Ölçüm ek verisi (prototip değerleri) yalnız burada verilir; `?bos=1` kayıtsız/boş hâlidir, ek veri taşımaz.
  const { prototipOlcumEki } = await import('@/lib/panel-olcum/ornek-urun-karti')
  const { urunKartiMetniDilden } = await import('../../../../(panel)/panel/urunler/[kod]/metin-dilden')
  const olcumEk = bos ? undefined : prototipOlcumEki(kodCoz(kod), urunKartiMetniDilden(lang))
  // `?yeniseri=1` (yalnız `yeni`): "+ Yeni seri" bloğu sahte tür ve marka listesiyle açılabilir, seri eylemi hiçbir yere yazmaz; yoksa blok eski kapalı görünümünde kalır.
  const { OLCUM_YENI_SERI_SECENEKLERI } = await import('@/lib/panel-olcum/ornek-yeni-seri')
  return UrunKartiSayfaGovdesi({
    supabase,
    lang,
    kod,
    sorgu: adresSorgusu,
    eylemler: yeniSeri ? { kaydet: olcumKaydetUrun, ekle: olcumEkleUrun, seriEkle: olcumSeriEkle } : { kaydet: olcumKaydetUrun, ekle: olcumEkleUrun },
    taban: PANEL_OLCUM_KOKU,
    olcumEk,
    yeniSeriSecenekleri: yeniSeri ? OLCUM_YENI_SERI_SECENEKLERI : 'kapali',
  })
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
async function kartIstemcisi(bos: boolean) {
  const { PANEL_OLCUM_VERISI } = await import('@/lib/panel-olcum/ornek-veri')
  const { urunKartiBosVerisi, urunKartiOlcumVerisi } = await import('@/lib/panel-olcum/ornek-urun-karti')
  const { sahtePanelIstemcisi } = await import('@/lib/panel-olcum/sahte-istemci')
  const veri = urunKartiOlcumVerisi(PANEL_OLCUM_VERISI)
  return sahtePanelIstemcisi(bos ? urunKartiBosVerisi(veri) : veri)
}
