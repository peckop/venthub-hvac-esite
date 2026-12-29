import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { teklifleriOku } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'
import { maliyetGorurMu } from '@/lib/panel/teklifler/yetki'
import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { dogrulanmisKimlik } from '@/lib/yetki/oturum'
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
  // Kimlik TEK kez doğrulanır: kiracı ve maliyet yetkisi aynı belirteçten gelir. Maliyet yetkisi okuma katmanına geçer; kâr değeri yetkisiz rolde istemciye hiç çıkmaz.
  const okuma = dogrulanmisKimlik(supabase).then((kimlik) => teklifleriOku(supabase, kimlik === null ? null : kiraciKimligiBelirtecten(kimlik.app_metadata), maliyetGorurMu(kimlik), kimlik === null ? null : kimlik.id))
  return TekliflerGovdesi({ okuma, lang, sorgu, csvEylemi: teklifCsvIndir, simdi: new Date() })
}
