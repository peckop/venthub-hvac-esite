import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import type { BirimOkuma, BirimSatiri } from './tipler'

/**
 * Panel › Ölçü birimleri okuma katmanı (URN-389). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YALNIZ GET (select); yazma yok.
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve HER sorguda `.eq('tenant_id', kiraciId)` ile süzülür; kiracı yoksa sorgu atılmaz, `yetkisiz` döner.
 * `birim_sozlugu` (`id, kod, ad_tr, ad_en, tam_sayi, pasif`) ve `birim_sozlugu_kullanim` görünümü (`kod, kullanim_sayisi`) 500'lük `.range` ile id/kod sırasıyla taranır
 * (PostgREST 1000'de sessiz keser; sayfa düşerse ya da toplanan satır bildirilen toplama ulaşmazsa okuma `olculemedi`, yarım liste dönmez).
 * 42501 → `yetkisiz`; başka hata, ağ hatası ve çözülemeyen HERHANGİ bir satır → `olculemedi` (hata ayrıntısı log'a ve ekrana yazılmaz); boş sözlük → `bos`.
 * Görünümde satırı olmayan birimin kullanımı 0'dır; görünümde sözlükte olmayan kod sayılmaz (yoksayılır).
 */

export const BIRIM_TARAMA_BOYU = 500
export const BIRIM_TARAMA_TAVANI = 20

const BIRIM_SECIM = 'id, kod, ad_tr, ad_en, tam_sayi, pasif'
const KULLANIM_SECIM = 'kod, kullanim_sayisi'

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const dolu = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''
const metinVeyaNull = (x: unknown): string | null => (dolu(x) ? x : null)

/** Ham `birim_sozlugu` satırları → birimler (kullanım 0). Çözülemeyen HERHANGİ bir satır bütün okumayı null yapar; aynı kod iki kez gelirse okunamayan veridir. */
export function birimleriCoz(ham: unknown): readonly BirimSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const gorulen = new Set<string>()
  const sonuc: BirimSatiri[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || !dolu(h.id) || !dolu(h.kod) || !dolu(h.ad_tr) || typeof h.tam_sayi !== 'boolean' || typeof h.pasif !== 'boolean') return null
    if (h.ad_en !== null && h.ad_en !== undefined && typeof h.ad_en !== 'string') return null
    if (gorulen.has(h.kod)) return null
    gorulen.add(h.kod)
    sonuc.push({ id: h.id, kod: h.kod, adTr: h.ad_tr, adEn: metinVeyaNull(h.ad_en), tamSayi: h.tam_sayi, pasif: h.pasif, kullanim: 0 })
  }
  return sonuc
}

/** Ham `birim_sozlugu_kullanim` satırları → kod → kullanım sayısı. Kodu ya da sayısı okunamayan (null, negatif, kesirli) satır bütün okumayı null yapar. */
export function kullanimlariCoz(ham: unknown): ReadonlyMap<string, number> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, number>()
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || !dolu(h.kod)) return null
    const n = h.kullanim_sayisi
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) return null
    harita.set(h.kod, (harita.get(h.kod) ?? 0) + n)
  }
  return harita
}

interface TaramaYaniti {
  data: unknown
  error: unknown
  count: number | null
}
type TaramaSonucu = { durum: 'tamam'; ham: unknown[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Bir tabloyu ya da görünümü sayfa sayfa tarar; her çağrı tek `await`. Her sayfa toplanan satır sayısından başlar: sunucu sayfayı kesse de satır atlanmaz. */
async function sayfaliTara(cagri: (bas: number, son: number) => PromiseLike<TaramaYaniti>): Promise<TaramaSonucu> {
  const ham: unknown[] = []
  for (let s = 0; s < BIRIM_TARAMA_TAVANI; s += 1) {
    const bas = ham.length
    const { data, error, count } = await cagri(bas, bas + BIRIM_TARAMA_BOYU - 1)
    if (error) return nesneMi(error) && error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (!Array.isArray(data) || typeof count !== 'number') return { durum: 'olculemedi' }
    const sayfa: unknown[] = data
    ham.push(...sayfa)
    if (ham.length >= count) return { durum: 'tamam', ham }
    if (sayfa.length === 0) return { durum: 'olculemedi' }
  }
  return { durum: 'olculemedi' }
}

/** Kiracının BÜTÜN ölçü birimleri ve kullanım sayıları. Hata ayrıntısı hiçbir yere yazılmaz; "kayıt yok", "okunamadı" ve "yetkisiz" ayrıdır. */
export async function olcuBirimleriniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<BirimOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const birimler = await sayfaliTara((bas, son) =>
      supabase.from('birim_sozlugu').select(BIRIM_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, son),
    )
    if (birimler.durum !== 'tamam') return birimler
    if (birimler.ham.length === 0) return { durum: 'bos' }
    const kullanimlar = await sayfaliTara((bas, son) =>
      supabase.from('birim_sozlugu_kullanim').select(KULLANIM_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('kod', { ascending: true }).range(bas, son),
    )
    if (kullanimlar.durum !== 'tamam') return kullanimlar
    const satirlar = birimleriCoz(birimler.ham)
    const kullanim = kullanimlariCoz(kullanimlar.ham)
    if (satirlar === null || kullanim === null) return { durum: 'olculemedi' }
    return { durum: 'tamam', satirlar: satirlar.map((s) => ({ ...s, kullanim: kullanim.get(s.kod) ?? 0 })) }
  } catch {
    return { durum: 'olculemedi' }
  }
}
