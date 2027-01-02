import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { seciliCoz, suzgecCoz } from '@/lib/panel/kuponlar/gorunum'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { durdurKupon, guncelleKupon, olusturKupon } from './eylemler'
import { KuponlarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Site › Kuponlar (şartname sartname-panelsite-iade-kupon-uye-sepet KP-1..KP-7; STS-115 yazma). Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer);
 * kapı, gerçek istemci ve sunucu eylemleri YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Yazma: yeni kupon, tarih / kullanım sınırı / en az tutar düzenleme, durdur / etkinleştir (neden zorunlu; denetim satırını işlev yazar).
 * Kod, tür ve değer sonradan değişmez. Deneme alanı yazma değildir. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function KuponlarSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  return KuponlarGovdesi({
    supabase,
    lang,
    suzgec: suzgecCoz(sorgu?.s),
    secili: seciliCoz(sorgu?.k),
    eylemler: { olustur: olusturKupon, durdur: durdurKupon, guncelle: guncelleKupon },
  })
}
