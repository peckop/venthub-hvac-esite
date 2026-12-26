import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { teklifleriOku } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { teklifCsvIndir } from './eylemler'
import { TekliflerGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Satış › Teklifler (STS-141; şartname SATIS-teklifler-liste-esleme, ilk dilim): SALT OKUNUR liste. Kapı ilk satırda (page.test.tsx ölçer). Veri yalnız oturumlu
 * sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok; kiracı belirteçten gelir ve sorguda açıkça süzülür. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 * Yazma yok: Yeni teklif, Gönder, Kabul, Siparişe, Revize, Kayıp, İptal ve Sil kapalı çizilir ("Henüz açık değil"). Tek sunucu eylemi CSV'dir (önce denetim izi).
 * Liste açılışında talepten taslak üretme yan etkisi (prototip) BİLEREK taşınmadı: bu sayfa hiçbir şey yazmaz.
 */
export default async function TekliflerSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = teklifSorgusu(await searchParams)
  const supabase = await supabaseSunucuIstemcisi()
  const okuma = kiraciKimligiOku(supabase).then((kiraciId) => teklifleriOku(supabase, kiraciId))
  return TekliflerGovdesi({ okuma, lang, sorgu, csvEylemi: teklifCsvIndir, simdi: new Date() })
}
