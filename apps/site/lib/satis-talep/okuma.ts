import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { imhaUyarisi } from './imha-uyarisi'
import type { GunlukOkuma, ImhaGunlukSatiri, ImhaUyarisi, TalepOkuma } from './tipler'

/**
 * Talep ve imha günlüğü okuma (STS-47). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); service_role yok.
 * KİŞİSEL VERİ LOGLANMAZ: bu dosyada console/log çağrısı yoktur; hata ayrıntısı (mesaj kişisel veri taşıyabilir) yutulur,
 * çağırana yalnız 'olculemedi' gider. RLS 0 satır döndürürse "yetki yok" ile "kayıt yok" ayırt edilemez (bilinen sınır).
 */

export const TALEP_SAYFA_SINIRI = 200

export interface TalepSuzgeci {
  tur?: string
  durum?: string
  /** Satır üst sınırı; varsayılan `TALEP_SAYFA_SINIRI`. */
  sinir?: number
}

/** Referans: kimliğin son 8 hanesi, büyük harf. */
export function talepReferansi(id: string): string {
  return id.slice(-8).toUpperCase()
}

export async function talepleriOku(supabase: SupabaseClient<Database>, suzgec: TalepSuzgeci = {}): Promise<TalepOkuma> {
  try {
    let sorgu = supabase.from('satis_talep').select('*')
    if (suzgec.tur !== undefined) sorgu = sorgu.eq('tur', suzgec.tur)
    if (suzgec.durum !== undefined) sorgu = sorgu.eq('durum', suzgec.durum)
    const { data, error } = await sorgu.order('created_at', { ascending: false }).limit(suzgec.sinir ?? TALEP_SAYFA_SINIRI)
    if (error || data === null) return { durum: 'olculemedi' }
    return data.length === 0 ? { durum: 'bos' } : { durum: 'tamam', satirlar: data }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Tablo tip dosyasında olana dek yalnız bu okuma zinciri için dar arayüz (any yok). */
interface GunlukIstemci {
  from(tablo: 'satis_talep_imha_gunlugu'): {
    select(sutunlar: string): {
      order(sutun: string, secenek: { ascending: boolean }): {
        limit(n: number): PromiseLike<{ data: ImhaGunlukSatiri[] | null; error: unknown }>
      }
    }
  }
}

const GUNLUK_SUTUNLARI = 'kosum_id, kosum_zamani, silinen, kalan, parti_sayisi, tenant_id'

export async function imhaGunlugunuOku(supabase: SupabaseClient<Database>): Promise<GunlukOkuma> {
  try {
    const istemci = supabase as unknown as GunlukIstemci
    const { data, error } = await istemci
      .from('satis_talep_imha_gunlugu')
      .select(GUNLUK_SUTUNLARI)
      .order('kosum_zamani', { ascending: false })
      .limit(1)
    if (error || data === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', satirlar: data }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Günlüğü okur ve uyarı durumunu verir (`simdi` enjekte). */
export async function imhaUyarisiOku(supabase: SupabaseClient<Database>, simdi: Date): Promise<ImhaUyarisi> {
  return imhaUyarisi(await imhaGunlugunuOku(supabase), simdi)
}
