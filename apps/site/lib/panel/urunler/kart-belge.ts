import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { type BelgeAyari, belgeAyari, belgeDizini, type SeriKatalogu, seriKatalogu } from '@/lib/belgeler/veri'

/**
 * Ürün kartı Belgeler okuması (URN-423 C). Belge kaynağı vitrinin model sayfasındakiyle AYNIDIR: statik katalog dizini (`lib/belgeler/katalog-dizini.json`)
 * ve aynı eşleştirme işlevi (`seriKatalogu`, anahtar: serinin `kod`'u); ayrı okuyucu, kopya ya da adres kurucusu yoktur, kart ile site aynı belgeyi gösterir.
 * Dizin herkese açık statik veridir; tek veritabanı okuması modelin serisinin `kod`'udur (kartta yalnız `aile_id` var): oturumlu istemci, açık kiracı ve seri
 * süzgeci (kural 12), yönetici anahtarı ve yazma yok. Çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider, ayrıntı yazılmaz; "belge yok" (`bos`) ile "okunamadı" ayrıdır.
 */
export type KartBelgeOkuma = { durum: 'tamam'; katalog: SeriKatalogu } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** `kiraciId` null ise (belirteçte kiracı yok) sorgu atılmaz, `yetkisiz` döner; seri bağı yoksa sorgu atılmaz, `bos` döner. */
export async function kartBelgesiniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, aileId: string | null, ayar: BelgeAyari = belgeAyari()): Promise<KartBelgeOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  if (aileId === null || aileId === '') return { durum: 'bos' }
  try {
    const yanit = await supabase.from('katalog_aile').select('kod').eq('tenant_id', kiraciId).eq('id', aileId).limit(1)
    if (yanit.error) return yanit.error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    const satir: unknown = Array.isArray(yanit.data) ? yanit.data[0] : undefined
    // Seri bağı var ama satır dönmedi: yönetici olmayan panel rolü taslak aileyi (katalog_aile_okuma_yonetici) göremez; bu "belge yok" değil, okunamadı (yetkisiz).
    if (satir === undefined || satir === null) return { durum: 'yetkisiz' }
    const kod = typeof satir === 'object' && 'kod' in satir && typeof satir.kod === 'string' ? satir.kod : null
    const katalog = seriKatalogu(belgeDizini(), kod ?? undefined, ayar)
    return katalog === null ? { durum: 'bos' } : { durum: 'tamam', katalog }
  } catch {
    return { durum: 'olculemedi' }
  }
}
