import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Markalar okuma katmanı (URN-375; şartname KI-2, prototip KatalogIcerik.dc.html 58 ve 72-73). Servis kalıbı: ilk parametre oturumlu
 * istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma yetkisi `katalog_marka_okuma_yonetici` ve katalog_aile yönetici politikalarındadır
 * (#3685); kiracı süzgeci hem politikada hem sorguda açıktır (URN-382).
 *
 * Prototipte marka çipi: katalogda serisi (modeli) olan her marka bir çip; seçili = sitede görünür. Görünürlük kaynağı
 * `katalog_marka.durum`'dur (`yayinda` = görünür; taslak/arşiv = gizli). Ayrı bir "gizli kimlikler" kaydı bu dilimde yoktur (yazma dilimi ister).
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" ile "okunamadı" ayrıdır.
 */

export interface MarkaSecenegi {
  id: string
  ad: string
  /** `durum === 'yayinda'`: çip seçili, marka sitede görünür. */
  gorunur: boolean
}

export type MarkaOkuma = { durum: 'tamam'; markalar: readonly MarkaSecenegi[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Ayrıştırılamayan marka satırı bütün okumayı `olculemedi` yapar (yarım liste göstermeyiz). */
export function markalariCoz(markaHam: unknown, aileHam: unknown): readonly MarkaSecenegi[] | null {
  if (!Array.isArray(markaHam) || !Array.isArray(aileHam)) return null
  const serili = new Set<string>()
  for (const a of aileHam as unknown[]) {
    if (!nesneMi(a) || !metinMi(a.marka_id) || a.marka_id === '') return null
    serili.add(a.marka_id)
  }
  const sonuc: MarkaSecenegi[] = []
  for (const m of markaHam as unknown[]) {
    if (!nesneMi(m) || !metinMi(m.id) || m.id === '' || !metinMi(m.ad) || m.ad === '' || !metinMi(m.durum)) return null
    if (!serili.has(m.id)) continue
    sonuc.push({ id: m.id, ad: m.ad, gorunur: m.durum === 'yayinda' })
  }
  return sonuc
}

const SAYFA_BOYUTU = 500
/** Kaçak döngü koruması: bu kadar sayfadan sonra okuma olculemedi olur (10 000 seri gerçek dışıdır). */
const EN_COK_SAYFA = 20

type Tarama = { durum: 'tamam'; satirlar: readonly unknown[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/**
 * PostgREST tek yanıtta 1000 satırda SESSİZCE keser: seri satırları 500'lük sayfalarla, benzersiz son anahtar (id) dahil tam sırayla taranır;
 * bir sayfa düşerse okuma düşer (yarım liste dönmez; eksik seri bir markayı "serisiz" gösterip çipini düşürürdü).
 */
async function aileMarkalariTara(supabase: SupabaseClient<Database>, kiraciId: string): Promise<Tarama> {
  const hepsi: unknown[] = []
  for (let sayfa = 0; sayfa < EN_COK_SAYFA; sayfa++) {
    const bas = sayfa * SAYFA_BOYUTU
    const yanit = await supabase.from('katalog_aile').select('id, marka_id').eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, bas + SAYFA_BOYUTU - 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error || !Array.isArray(yanit.data)) return { durum: 'olculemedi' }
    hepsi.push(...(yanit.data as unknown[]))
    if (yanit.data.length < SAYFA_BOYUTU) return { durum: 'tamam', satirlar: hepsi }
  }
  return { durum: 'olculemedi' }
}

const MARKA_SAYFA_SINIRI = 1000

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve HER sorguda `tenant_id` ile süzülür (veritabanı politikası ikinci kapıdır). Kiracı yoksa
 * (`null`) hiçbir sorgu atılmaz ve `yetkisiz` döner; varsayılan kiracıya düşülmez.
 */
export async function markalariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<MarkaOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const [marka, aile] = await Promise.all([
      supabase.from('katalog_marka').select('id, ad, durum').eq('tenant_id', kiraciId).order('sira', { ascending: true }).order('ad', { ascending: true }).order('id', { ascending: true }).limit(MARKA_SAYFA_SINIRI),
      aileMarkalariTara(supabase, kiraciId),
    ])
    if (yetkisizMi(marka.error) || aile.durum === 'yetkisiz') return { durum: 'yetkisiz' }
    if (marka.error || aile.durum === 'olculemedi') return { durum: 'olculemedi' }
    // PostgREST 1000'de sessiz keser: sınıra ulaşan marka listesi kesilmiş olabilir, okunamadı sayılır.
    if (Array.isArray(marka.data) && marka.data.length >= MARKA_SAYFA_SINIRI) return { durum: 'olculemedi' }
    const markalar = markalariCoz(marka.data, aile.satirlar)
    return markalar === null ? { durum: 'olculemedi' } : { durum: 'tamam', markalar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
