import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rpcArgumanlari } from '../okuma'
import type { MevcutModel, SeriKaydi, TurKaydi } from './onizleme'
import type { TeknikAlan, TeknikAlanlar } from './tipler'

/**
 * "İçe aktar" kutusunun bağlamı (URN-408): önizlemenin eşleştireceği mevcut modeller, seriler, türler ve teknik alan sözlüğü. Servis kalıbı: ilk parametre oturumlu istemci (kural 2),
 * kiracı çağıranın verdiği (belirteçten okunmuş) kimlik; kiracı yoksa HİÇBİR sorgu atılmaz (`yetkisiz`). Hata ayrıntısı sızmaz: çağırana yalnız `yetkisiz` ya da `olculemedi` gider.
 *  - `mevcut` ürün KARTININ okuduğu damgayla AYNI kaynaktan gelir: kart `katalog_panel_model_oku` ile `to_jsonb(katalog_model).updated_at` okur; model listesi RPC'si de
 *    `katalog_model.updated_at` sütununu `guncelleme` olarak jsonb ile taşır. Aynı sütun, aynı jsonb biçimi, HAM metin (dönüştürülmez); yazma bunu kartın o anki damgasıyla birebir karşılaştırır.
 *  - Eşleşme anahtarı SKU'dur (canlıda `model_kodu` boştur), kırpılmış ve harf duyarlı.
 *  - Yarım bağlam sunulmaz: sayfa tavanı aşılır, bir satır bozuksa ya da damga yoksa tümü `olculemedi` olur (eksik `mevcut` var olan modeli "yeni" gösterirdi).
 */

export interface IceAktarBaglami {
  /** SKU → kayıt; Map sunucudan istemciye geçemez, düz çift dizisi olarak taşınır. */
  readonly mevcut: readonly (readonly [string, MevcutModel])[]
  readonly seriler: readonly SeriKaydi[]
  readonly turler: readonly TurKaydi[]
  readonly teknik: TeknikAlanlar
}

export type IceAktarBaglamOkuma = { durum: 'tamam'; baglam: IceAktarBaglami } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const MODEL_SAYFA_BOYU = 200
/** 200 × 60 = 12 000 model: tavan aşılırsa eksik liste sunulmaz. */
const MODEL_EN_COK_SAYFA = 60
const KAYIT_SAYFA_BOYU = 500
const KAYIT_EN_COK_SAYFA = 20
const OZELLIK_SINIRI = 1000

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const dolu = (x: unknown): x is string => metinMi(x) && x !== ''
const YETKISIZ_KODU = '42501'

class Olculemedi extends Error {}
class Yetkisiz extends Error {}

function hataKontrol(hata: { code?: string } | null): void {
  if (hata === null) return
  throw hata.code === YETKISIZ_KODU ? new Yetkisiz() : new Olculemedi()
}

async function mevcutlariOku(supabase: SupabaseClient<Database>, kiraciId: string): Promise<(readonly [string, MevcutModel])[]> {
  const sonuc: (readonly [string, MevcutModel])[] = []
  for (let sayfa = 1; sayfa <= MODEL_EN_COK_SAYFA; sayfa += 1) {
    const p = { p_ara: null, p_durum: null, p_kaynak: null, p_aile_id: null, p_fotosuz: null, p_teklif_modu: null, p_sirala: 'sku', p_yon: 'asc' as const, p_sayfa: sayfa, p_boyut: MODEL_SAYFA_BOYU }
    const { data, error } = await supabase.rpc('katalog_panel_model_liste', rpcArgumanlari(kiraciId, p, sayfa))
    hataKontrol(error)
    if (!nesneMi(data) || !Array.isArray(data.satirlar)) throw new Olculemedi()
    const satirlar: unknown[] = data.satirlar
    for (const s of satirlar) {
      if (!nesneMi(s) || !dolu(s.sku) || !dolu(s.guncelleme)) throw new Olculemedi()
      sonuc.push([s.sku.trim(), { kaynak: metinMi(s.kaynak) ? s.kaynak : null, guncelleme: s.guncelleme }])
    }
    if (satirlar.length < MODEL_SAYFA_BOYU) return sonuc
  }
  throw new Olculemedi()
}

async function kayitlariOku(supabase: SupabaseClient<Database>, kiraciId: string, tablo: 'katalog_aile' | 'katalog_kategori'): Promise<Record<string, unknown>[]> {
  const sonuc: Record<string, unknown>[] = []
  for (let sayfa = 0; sayfa < KAYIT_EN_COK_SAYFA; sayfa += 1) {
    const bas = sayfa * KAYIT_SAYFA_BOYU
    const sorgu =
      tablo === 'katalog_aile'
        ? supabase.from('katalog_aile').select('id, ad_tr, kod, durum').eq('tenant_id', kiraciId)
        : supabase.from('katalog_kategori').select('id, ad_tr, ad_en, kod').eq('tenant_id', kiraciId).eq('kademe', 2)
    const { data, error } = await sorgu.order('id', { ascending: true }).range(bas, bas + KAYIT_SAYFA_BOYU - 1)
    hataKontrol(error)
    if (!Array.isArray(data)) throw new Olculemedi()
    const satirlar: unknown[] = data
    for (const s of satirlar) {
      if (!nesneMi(s)) throw new Olculemedi()
      sonuc.push(s)
    }
    if (satirlar.length < KAYIT_SAYFA_BOYU) return sonuc
  }
  throw new Olculemedi()
}

/**
 * `katalog_ozellik.bicim` bir GÖRÜNÜM biçimidir (say, say1, guc, cap, faz, atis, evet, metin), alan tipi değil. Alan tipi prototip sözlüğünden (stok/assets/veri/teknik-alanlar-2026-11-03.json,
 * panel-veri.js:35 `AL[x].tip === 'sayi'` ise sayı, değilse metin) gelir: say, say1, guc (güç, W/kW), cap (kanal çapı, mm) → sayı; metin, faz (seçim: değer metin saklanır) → metin.
 * `evet` (var/yok) ve `atis` (deşarj tipi) prototip sözlüğünde YOK; prototip bu sütunları tanımaz (AL[x] yok → yoksayılır), biz de aynısını yaparız: sütun tanınmaz ve önizleme
 * "tanınmayan sütun" uyarısı verir (sessiz yanlış yazım yok).
 */
export function teknikTipi(bicim: unknown): TeknikAlan['tip'] | null {
  if (bicim === 'say' || bicim === 'say1' || bicim === 'guc' || bicim === 'cap') return 'sayi'
  if (bicim === 'metin' || bicim === 'faz') return 'metin'
  return null
}

async function teknikOku(supabase: SupabaseClient<Database>, kiraciId: string): Promise<TeknikAlanlar> {
  const { data, error } = await supabase.from('katalog_ozellik').select('anahtar, bicim, birim').eq('tenant_id', kiraciId).eq('durum', 'yayinda').order('anahtar', { ascending: true }).limit(OZELLIK_SINIRI)
  hataKontrol(error)
  if (!Array.isArray(data) || data.length >= OZELLIK_SINIRI) throw new Olculemedi()
  const satirlar: unknown[] = data
  const sonuc: Record<string, TeknikAlan> = {}
  for (const s of satirlar) {
    if (!nesneMi(s) || !dolu(s.anahtar)) throw new Olculemedi()
    const tip = teknikTipi(s.bicim)
    if (tip === null) continue
    sonuc[s.anahtar] = dolu(s.birim) ? { tip, birim: s.birim } : { tip }
  }
  return sonuc
}

export async function iceAktarBaglaminiOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<IceAktarBaglamOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const [mevcut, aileler, kategoriler, teknik] = await Promise.all([mevcutlariOku(supabase, kiraciId), kayitlariOku(supabase, kiraciId, 'katalog_aile'), kayitlariOku(supabase, kiraciId, 'katalog_kategori'), teknikOku(supabase, kiraciId)])
    const seriler: SeriKaydi[] = []
    for (const a of aileler) {
      if (!dolu(a.id) || !dolu(a.ad_tr)) continue
      // arşivdeki seri eşleşme adayı değildir (yeni modeli arşivli seriye bağlamayız)
      if (a.durum === 'arsiv') continue
      seriler.push(dolu(a.kod) ? { id: a.id, ad: a.ad_tr, kod: a.kod } : { id: a.id, ad: a.ad_tr })
    }
    const turler: TurKaydi[] = []
    for (const k of kategoriler) {
      if (!dolu(k.id) || !dolu(k.ad_tr)) continue
      turler.push({ id: k.id, adTr: k.ad_tr, ...(dolu(k.ad_en) ? { adEn: k.ad_en } : {}), ...(dolu(k.kod) ? { kod: k.kod } : {}) })
    }
    return { durum: 'tamam', baglam: { mevcut, seriler, turler, teknik } }
  } catch (e) {
    return e instanceof Yetkisiz ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
  }
}
