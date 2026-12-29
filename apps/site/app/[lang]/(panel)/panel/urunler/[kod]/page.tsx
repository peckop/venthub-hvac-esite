import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { ekleUrun, kaydetUrun, seriEkle } from './eylemler'
import { UrunKartiSayfaGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ürün kartı (TSR-260 PR1 okuma ve çizim, PR2 yazma; şartname UK-1..UK-24, HL-1..HL-12). Kapı ilk satırda (INV-YENI-SITE-PANEL-KAPI-1).
 * Gövde (`govde.tsx`) ölçüm yoluyla ortaktır (URN-404); bu dosya yalnız kapıyı, oturumlu sunucu istemcisini ve gerçek yazma eylemlerini (`eylemler.ts`) verir. Yönetici anahtarı yok.
 * Yazma bu dosyada DEĞİL, `eylemler.ts` sunucu eylemlerindedir (gövdeye prop olarak verilir).
 */
export default async function UrunKartiSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; kod: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang, kod } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  return UrunKartiSayfaGovdesi({ supabase, lang, kod, sorgu, eylemler: { kaydet: kaydetUrun, ekle: ekleUrun, seriEkle } })
}
