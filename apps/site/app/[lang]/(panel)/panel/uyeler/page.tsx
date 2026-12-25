import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { KULLANICILAR_YOLU, panelAdresi } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/uyeler/gorunum'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { kaydetRol } from './eylemler'
import { UyelerGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Site › Site kullanıcıları (şartname sartname-panelsite-iade-kupon-uye-sepet UY-1..UY-5). Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer);
 * kapı, gerçek istemci ve sunucu eylemi YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Yazma YALNIZ "Rolü kaydet": oturum rolü `super_admin` ise kart rol formunu çizer (sunucu eylemi `eylemler.ts` şartı ayrıca denetler); başka rolde rol seçici,
 * Neden ve düğmeler kartta çizilir ama devre dışıdır ("Henüz açık değil"). "Personel ve roller" bağlantısı Kullanıcılar ekranına gider (STS-126; ölçüm yolunda devre dışıdır). "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function UyelerSayfasi({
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
  return UyelerGovdesi({ supabase, lang, suzgec, rolEylemi: kaydetRol, personelAdresi: panelAdresi(lang, KULLANICILAR_YOLU) })
}
