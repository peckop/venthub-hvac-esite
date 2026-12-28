import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { imhaUyarisi } from './imha-uyarisi'
import type { GunlukOkuma, ImhaUyarisi, TalepOkuma } from './tipler'

/**
 * Talep ve imha günlüğü okuma (STS-47). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); service_role yok.
 * KİŞİSEL VERİ LOGLANMAZ: bu dosyada console/log çağrısı yoktur; hata ayrıntısı (mesaj kişisel veri taşıyabilir) yutulur,
 * çağırana yalnız 'olculemedi' gider.
 * RLS yetkisiz çağıranda hata değil 0 satır döndürür. Bu yüzden liste ya da günlük BOŞ geldiğinde, politikanın kullandığı aynı karar
 * `erp_yetki_alan_k('teklif','gor')` (authenticated EXECUTE: migration 20261222100000 satır 205) sorulur: false → 'yetkisiz',
 * RPC hatası → 'olculemedi', true → gerçekten boş. Dolu sonuçta RPC çağrılmaz.
 */

export const TALEP_SAYFA_SINIRI = 200

/**
 * Listenin gösterdiği sütunlar (`TalepSatiri` ile aynı küme). Kiracı, KVKK onay/saklama ve bildirim durumu OKUNMAZ. `pazarlama_izni` çekmecedeki "Kampanya izni" satırıdır
 * (tek mantıksal değer; izin zamanı, dili ve metin sürümü gibi ayrıntılar okunmaz).
 */
const TALEP_SUTUNLARI =
  'id, tur, kaynak, durum, ad, eposta, telefon, firma, rol, donus_kanallari, il, proje_durumu, zaman, proje_adi, ek_not, ihtiyac, teknik, red_nedeni, created_at, urunler, pazarlama_izni'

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

/** Boş sonucun nedeni: gerçekten boş mu, yetki mi yok, ölçülemedi mi. */
async function bosNedeni(supabase: SupabaseClient<Database>): Promise<'bos' | 'yetkisiz' | 'olculemedi'> {
  try {
    const { data, error } = await supabase.rpc('erp_yetki_alan_k', { p_alan: 'teklif', p_eylem: 'gor' })
    if (error || typeof data !== 'boolean') return 'olculemedi'
    return data ? 'bos' : 'yetkisiz'
  } catch {
    return 'olculemedi'
  }
}

/**
 * Kiracı süzgeci (STS-127, kural 12): `kiraciId` doğrulanmış belirteçten bir kez okunur (`kiraciKimligiOku`); RLS ikinci kattır, açık `.eq('tenant_id')`
 * birincidir. Kiracı yoksa (`null`) sorgu ATILMAZ ve durum 'yetkisiz' olur.
 */
export async function talepleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, suzgec: TalepSuzgeci = {}): Promise<TalepOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const sinir = suzgec.sinir ?? TALEP_SAYFA_SINIRI
    let sorgu = supabase.from('satis_talep').select(TALEP_SUTUNLARI).eq('tenant_id', kiraciId)
    if (suzgec.tur !== undefined) sorgu = sorgu.eq('tur', suzgec.tur)
    if (suzgec.durum !== undefined) sorgu = sorgu.eq('durum', suzgec.durum)
    // Bir fazla satır istenir: fazlası geldiyse liste kesilmiştir (ekranda söylenir).
    const { data, error } = await sorgu.order('created_at', { ascending: false }).limit(sinir + 1)
    if (error || data === null) return { durum: 'olculemedi' }
    if (data.length === 0) {
      const neden = await bosNedeni(supabase)
      return { durum: neden }
    }
    return { durum: 'tamam', satirlar: data.slice(0, sinir), kesildi: data.length > sinir }
  } catch {
    return { durum: 'olculemedi' }
  }
}

const GUNLUK_SUTUNLARI = 'kosum_id, kosum_zamani, silinen, kalan, parti_sayisi, tenant_id'

export async function imhaGunlugunuOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<GunlukOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase
      .from('satis_talep_imha_gunlugu')
      .select(GUNLUK_SUTUNLARI)
      .eq('tenant_id', kiraciId)
      .order('kosum_zamani', { ascending: false })
      .limit(1)
    if (error || data === null) return { durum: 'olculemedi' }
    if (data.length === 0) {
      // Günlük boş: gerçekten hiç koşmadı mı, yoksa okuma yetkisi mi yok?
      const neden = await bosNedeni(supabase)
      return neden === 'bos' ? { durum: 'tamam', satirlar: data } : { durum: neden }
    }
    return { durum: 'tamam', satirlar: data }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Günlüğü okur ve uyarı durumunu verir (`simdi` enjekte). */
export async function imhaUyarisiOku(supabase: SupabaseClient<Database>, kiraciId: string | null, simdi: Date): Promise<ImhaUyarisi> {
  return imhaUyarisi(await imhaGunlugunuOku(supabase, kiraciId), simdi)
}
