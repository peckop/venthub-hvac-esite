import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { YazilarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Yazılar (TSR-262; şartname sartname-panelyazi YZ-2, YZ-3, YZ-16; prototip PanelYazi.dc.html 42-53, 77-86): SALT OKUNUR liste kipi.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer); kapı ve gerçek istemci YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Canlıda `icerik_yazi` okuma politikası yalnız YAYINDAKİ yazıları verir (25 Aralık ölçümü): taslak ve arşiv görünmez ve ekran bunu söyler;
 * İki bölüm başlığı prototipteki gibi çizilir (URN-400) ama yazılar yalnız "Sitedeki yazılar"dadır: panelde yazılanları ayırmak için gereken kaynak kolonu okunamıyor,
 * "Panelde yazılanlar" bölümü nedenini söyler. Yeni yazı ve satırlar etkin görünür, basılınca "Henüz açık değil" der (yazma, düzenleme, silme, yayımlama arka ucu yok);
 * liste kipinde Kaydet çubuğu da yoktur (YZ-12).
 */
export default async function YazilarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return YazilarGovdesi({ supabase, lang })
}
