import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { kurlariCoz, sayiVeyaNull } from './kur'
import { type FiyatListesi, type FiyatOkuma, KUR_PARALARI, type KurOkuma, type ListeOkuma, type ModelFiyati } from './tipler'

/**
 * Panel › Fiyatlar okuma katmanı (URN-376). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YAZMA YOK.
 * Kiracı süzgeci hem politikada (RLS) hem sorguda açıktır (URN-382): `katalog_model_fiyat` ve `katalog_fiyat_listesi` yönetici okuma politikaları
 * `20261224220000_panel_okuma_yetkisi.sql`'dedir, `currency_rates` kiracı okuma politikalıdır; her okuma `tenant_id` süzgeciyle gider.
 * Kiracı kimliği `kiraciKimligiOku`'dan gelir; `null` ise hiçbir sorgu atılmaz ve `yetkisiz` döner (varsayılan kiracıya düşülmez).
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" (boş dizi),
 * "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */

/** PostgREST tek yanıtta en çok bu kadar satır döner; bu sınıra ulaşan okuma kesilmiş olabilir ve okunamadı sayılır (sessiz kesme yok). */
export const FIYAT_SAYFA_SINIRI = 1000

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x !== '' ? x : null)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Ayrıştırılamayan liste satırı bütün okumayı `olculemedi` yapar (yarım liste göstermeyiz). */
export function listeleriCoz(ham: unknown): readonly FiyatListesi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: FiyatListesi[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h)) return null
    const { id, kod, para_birimi: para, aktif, durum } = h
    if (!metinMi(id) || id === '' || !metinMi(kod) || kod === '' || !metinMi(para) || para === '' || typeof aktif !== 'boolean' || !metinMi(durum)) return null
    sonuc.push({ id, kod, segment: metinVeyaNull(h.segment), paraBirimi: para, gecerliBas: metinVeyaNull(h.gecerli_bas), gecerliBit: metinVeyaNull(h.gecerli_bit), aktif, durum })
  }
  return sonuc
}

/** Ayrıştırılamayan fiyat satırı bütün okumayı `olculemedi` yapar. `brut` null olabilir (kayıtta yoksa), `net` ve `kdv_orani` olamaz. */
export function fiyatlariCoz(ham: unknown): readonly ModelFiyati[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: ModelFiyati[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h)) return null
    const { id, model_id: modelId, liste_id: listeId, para_birimi: para, gecerli_bas: bas, durum, turetilmis } = h
    if (!metinMi(id) || id === '' || !metinMi(modelId) || modelId === '' || !metinMi(listeId) || listeId === '' || !metinMi(para) || para === '') return null
    if (!metinMi(bas) || !metinMi(durum) || typeof turetilmis !== 'boolean') return null
    const net = sayiVeyaNull(h.net)
    const kdv = sayiVeyaNull(h.kdv_orani)
    if (net === null || kdv === null) return null
    const brut = h.brut === null || h.brut === undefined ? null : sayiVeyaNull(h.brut)
    if (h.brut !== null && h.brut !== undefined && brut === null) return null
    sonuc.push({ id, modelId, listeId, paraBirimi: para, net, kdvOrani: kdv, brut, gecerliBas: bas, gecerliBit: metinVeyaNull(h.gecerli_bit), turetilmis, durum })
  }
  return sonuc
}

/**
 * Kur kartı verisi: her yabancı para (USD, EUR) için en yeni birkaç `currency_rates` satırı; en yeni seçimi `kurlariCoz`'dedir.
 * `bugun`: İstanbul takvim günü (YYYY-MM-DD), bayatlık hesabı için çağıran verir (saf test edilebilsin).
 */
export async function kurlariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, bugun: string): Promise<KurOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanitlar = await Promise.all(
      KUR_PARALARI.map((para) =>
        supabase
          .from('currency_rates')
          .select('base_ccy, quote_ccy, rate, spread_pct, source, effective_date, fetched_at')
          .eq('tenant_id', kiraciId)
          .eq('base_ccy', 'TRY')
          .eq('quote_ccy', para)
          .order('effective_date', { ascending: false })
          .order('fetched_at', { ascending: false })
          .limit(5),
      ),
    )
    if (yanitlar.some((y) => yetkisizMi(y.error))) return { durum: 'yetkisiz' }
    if (yanitlar.some((y) => y.error)) return { durum: 'olculemedi' }
    const kurlar = kurlariCoz(
      yanitlar.flatMap((y) => (Array.isArray(y.data) ? (y.data as unknown[]) : [null])),
      bugun,
    )
    return kurlar === null ? { durum: 'olculemedi' } : { durum: 'tamam', kurlar }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/** Fiyat listesi başlıkları (kod sırasıyla). Liste yoksa `tamam` ve boş dizi. */
export async function listeleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<ListeOkuma> {
  // URN-382: kiracı yoksa sorgu atılmaz (varsayılan kiracıya düşülmez); `tenant_id` süzgeci RLS'in yanında açık ikinci kapıdır.
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase.from('katalog_fiyat_listesi').select('id, kod, segment, para_birimi, gecerli_bas, gecerli_bit, aktif, durum').eq('tenant_id', kiraciId).order('kod', { ascending: true }).limit(FIYAT_SAYFA_SINIRI)
    if (yetkisizMi(error)) return { durum: 'yetkisiz' }
    if (error) return { durum: 'olculemedi' }
    const listeler = listeleriCoz(data)
    if (listeler === null || listeler.length >= FIYAT_SAYFA_SINIRI) return { durum: 'olculemedi' }
    return { durum: 'tamam', listeler }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/**
 * Verilen modellerin BÜTÜN fiyat kayıtları (çoklu liste, çoklu para birimi). Model kimliği yoksa sorgu atılmaz. Tutarlar olduğu gibi gelir;
 * geçerlilik tarihine göre eleme ya da hesap yapılmaz.
 */
export async function modelFiyatlariniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, modelKimlikleri: readonly string[]): Promise<FiyatOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  if (modelKimlikleri.length === 0) return { durum: 'tamam', fiyatlar: [] }
  try {
    const { data, error } = await supabase
      .from('katalog_model_fiyat')
      .select('id, model_id, liste_id, para_birimi, net, kdv_orani, brut, gecerli_bas, gecerli_bit, turetilmis, durum')
      .eq('tenant_id', kiraciId)
      .in('model_id', [...modelKimlikleri])
      .order('model_id', { ascending: true })
      .order('gecerli_bas', { ascending: false })
      .limit(FIYAT_SAYFA_SINIRI)
    if (yetkisizMi(error)) return { durum: 'yetkisiz' }
    if (error) return { durum: 'olculemedi' }
    const fiyatlar = fiyatlariCoz(data)
    if (fiyatlar === null || fiyatlar.length >= FIYAT_SAYFA_SINIRI) return { durum: 'olculemedi' }
    return { durum: 'tamam', fiyatlar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
