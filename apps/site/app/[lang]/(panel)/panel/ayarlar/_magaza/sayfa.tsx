import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import type { MagazaKaydetEylemi } from '@/lib/panel/ayar/magaza-yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'

import { magazaGovdesi, type MagazaSekmesi } from './govde'

export type { MagazaSekmesi } from './govde'

/**
 * Mağaza ayarları sayfalarının üretim girişi (TSR-263). Çağıran `page.tsx` kapıyı (`panelKapisi`) ilk satırda kendisi koşar (INV-YENI-SITE-PANEL-KAPI-1); buraya kapıdan SONRA gelinir.
 * Dil geçersizse 404. Veri yalnız oturumlu sunucu istemcisiyle okunur (yönetici anahtarı yok, kiracı yalnız belirteçten). Gövde `govde.tsx`'tedir
 * (ölçüm yolu aynı gövdeyi örnek veriyle çizer); gerçek istemci YALNIZ burada kurulur, üretim yolunda sahte dal yoktur.
 */
export async function magazaSayfasi(sekme: MagazaSekmesi, params: Promise<{ lang: string }>, kaydet?: MagazaKaydetEylemi): Promise<ReactNode> {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return magazaGovdesi(sekme, lang, supabase, undefined, kaydet)
}
