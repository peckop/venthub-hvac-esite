import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

import type { Dil } from '@/lib/dil'
import { teknikAlanlariBirlestir } from '@/lib/panel/teknik-alanlar/birlestir'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { teknikAlanlariOku } from '@/lib/panel/teknik-alanlar/okuma'

import type { TeknikMetni } from './metin'
import { TeknikListe } from './teknik-liste'

/**
 * Panel › Teknik alanlar veri bölümü (URN-378). Üç durum ayrıdır: kayıt yok (boş metin), okunamadı (`liste.okunamadi`), yetkisiz (`liste.yetkisiz`);
 * hata boş liste gibi gösterilmez. Hata ayrıntısı ekrana yazılmaz.
 */
export async function TeknikVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: TeknikMetni }) {
  const okuma = await teknikAlanlariOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum !== 'tamam') return <p role="alert">{okuma.durum === 'yetkisiz' ? metin['liste.yetkisiz'] : metin['liste.okunamadi']}</p>
  const turler = teknikAlanlariBirlestir(okuma.veri, dil)
  if (turler.length === 0) return <p data-teknik-yok="">{metin['pt.bos']}</p>
  return <TeknikListe turler={turler} dil={dil} metin={metin} />
}
