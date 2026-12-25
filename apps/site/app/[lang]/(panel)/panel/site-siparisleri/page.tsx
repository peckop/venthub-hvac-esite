import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { suzgecCoz } from '@/lib/panel/site-siparisleri/gorunum'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { gecSiparis } from './eylemler'
import { SiparislerGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Site siparişleri (STS-107 okuma; STS-115 durum geçişi; şartname sartname-panelsite-siparisler A1-A18, prototip PanelSite.dc.html).
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer); kapı, gerçek istemci ve sunucu eylemi YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Yazma: yalnız `hazırlanıyor`, `teslim edildi` ve ÖDENMEMİŞ siparişin `iptal`i (sunucu eylemi `gecSiparis`); neden zorunlu, denetim satırını işlev yazar.
 * Kapalı kalanlar "Henüz açık değil": elle Ödendi, kargoya verildi, ödenmiş siparişin iptali, iç not, iade aç, e-posta. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function SiteSiparisleriSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const suzgec = suzgecCoz((await searchParams)?.s)
  const supabase = await supabaseSunucuIstemcisi()
  return SiparislerGovdesi({ supabase, lang, suzgec, eylem: gecSiparis })
}
