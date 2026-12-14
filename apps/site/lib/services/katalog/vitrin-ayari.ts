import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, secim, tekilSonucu } from './sorgu'
import { VITRIN_AYARI_KOLONLARI, type KatalogVitrinAyari } from './tipler'

/**
 * Kiracının yayındaki vitrin ayarı (kiracı başına tek satır, M1 `vitrin_ayari_tenant_tek_uq`; kiracıyı RLS kapsar, vitrinde tek
 * kiracı vardır). Yalnız garanti süresi ve stok gösterim kipi okunur: `sirket`, `yasal_deger` ve `satis_kipi` M2 §11'de iç kolondur
 * (anon için kolon düzeyinde kapalı, listeye girerse sorgu 42501 verir) ve `satis_kipi` ayrıca yer tutucudur (tek kaynak `site_settings`).
 *
 * Yayında satır yoksa `null`: ayarın yokluğunda ne çizileceği (ör. garanti satırı hiç çizilmez, `garanti_yil = null` da "iddia yok"
 * demektir) çizen tarafın kararıdır, servis varsayılan UYDURMAZ. Birden çok yayında satır kuralın ihlalidir; belirsiz ayar seçilmez,
 * hata yükselir (`KatalogOkumaHatasi`, PGRST116).
 *
 * Geniş okumadır: satırın kimliği yoktur, yükleyici onu `etiket.vitrinAyari(…)` ile etiketler (`yukleyici.ts`).
 */
export async function vitrinAyari(supabase: SupabaseClient<Database>): Promise<KatalogVitrinAyari | null> {
  const yanit = await supabase
    .from('vitrin_ayari')
    .select(secim(VITRIN_AYARI_KOLONLARI))
    .eq('durum', YAYINDA)
    .maybeSingle()
  return tekilSonucu('vitrin_ayari', yanit)
}
