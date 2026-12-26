import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { suzgecCoz } from '@/lib/panel/kullanicilar/gorunum'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { kaydetKullaniciRol, kullaniciCsvIndir, kullaniciExcelIndir, topluKullaniciRol } from './eylemler'
import { KullanicilarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Kullanıcılar (personel ve roller; STS-126; şartname sartname-panelkullanicilar-2026-12-24, ilk dilim). Kapı ilk satırda (page.test.tsx ölçer).
 * Yalnız firma sahibi (`super_admin`) görür: rol belirteçten okunur ve başka rolde veri sorgusu atılmaz. Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS),
 * yönetici anahtarı yok. Kullanıcılar = personel, Üyeler (müşteri) ayrı ekrandır; `user` rolü burada çizilmez.
 * Yazma: tek rol, toplu rol (sıralı) ve CSV (denetim izi önce); hepsi `eylemler.ts`'te yetkilendirilir. STS-135 PR-B: roller, yetki matrisi ve işlem günlüğü
 * SALT OKUMA bölümleri (`bolumler.tsx`; veri `roller-okuma.ts`, `gunluk-okuma.ts`; yazma düğmeleri çizilir ama "Henüz açık değil"). Dilim dışı (veri yok, uydurulmaz):
 * davet, durum, son giriş, şube, onay eşiği.
 */
export default async function KullanicilarSayfasi({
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
  // CSV ve Excel eylemleri (`eylemler.ts`, önce iz kaydı) rayın "İndir" bloğuna bağlıdır (prototip konumu); dosyayı sunucu üretir.
  return KullanicilarGovdesi({ supabase, lang, suzgec, eylemler: { rolEylemi: kaydetKullaniciRol, topluEylemi: topluKullaniciRol, csvEylemi: kullaniciCsvIndir, excelEylemi: kullaniciExcelIndir } })
}
