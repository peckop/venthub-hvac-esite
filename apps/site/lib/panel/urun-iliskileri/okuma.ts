import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sinyalle } from '@/lib/panel/liste/sinyal'
import type { KimlikSonucu, ListeDurumu } from '@/lib/panel/liste/tipler'

import { iliskiKimlikleri } from './sorgu'
import { type IliskiOkuma, iliskiTuruMu, type IliskiSatiri, type IliskiTuru } from './tipler'

/**
 * Panel › Ürün ilişkileri okuma katmanı (URN-383; IM-2, IM-3). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YALNIZ GET (select).
 * `iliskileriOku`:
 *  - kiracı yoksa sorgu atılmaz, `yetkisiz`; her sorguda `.eq('tenant_id', kiraciId)` (yazma yok, UI-8);
 *  - `katalog_model_iliski` (`kaynak_model_id, hedef_model_id, tur, sira`) ve `katalog_model` (`id, sku, ad_tr, ad_en`) 500'lük `.range` ile id sırasıyla taranır
 *    (PostgREST 1000'de sessiz keser; sayfa düşerse ya da toplanan satır bildirilen toplama ulaşmazsa okuma `olculemedi`, yarım liste dönmez);
 *  - 42501 → `yetkisiz`, başka hata ve `iliskiSatirlariniCoz` null → `olculemedi` (hata ayrıntısı log'a ve ekrana yazılmaz);
 *  - boş sonuç → `{ durum: 'bos' }` (ilişki yoksa model taraması atılmaz).
 * `iliskiSatirlariniCoz` ham satırların ekran satırına SAF eşlemesidir (ağ yok).
 */

/** Tek taramada istenen sayfa boyu ve en çok sayfa sayısı (60.000 satır); tavana varılırsa okuma `olculemedi`dir. */
export const ILISKI_TARAMA_BOYU = 500
export const ILISKI_TARAMA_TAVANI = 120

const ILISKI_SECIM = 'kaynak_model_id, hedef_model_id, tur, sira'
const MODEL_SECIM = 'id, sku, ad_tr, ad_en'

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x : null)

interface ModelOzeti {
  kod: string
  adTr: string | null
  adEn: string | null
}

function modelleriCoz(ham: unknown): ReadonlyMap<string, ModelOzeti> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, ModelOzeti>()
  for (const m of ham as unknown[]) {
    if (!nesneMi(m) || !metinMi(m.id) || m.id === '' || !metinMi(m.sku) || m.sku === '') return null
    // ad_tr null olabilir (ad henüz yok): null kalır. Başka tür (sayı vb.) okunamayan veridir.
    if (m.ad_tr !== null && m.ad_tr !== undefined && !metinMi(m.ad_tr)) return null
    harita.set(m.id, { kod: m.sku, adTr: metinVeyaNull(m.ad_tr), adEn: metinVeyaNull(m.ad_en) })
  }
  return harita
}

/**
 * Ham ilişki ve model satırları → ekran satırları. Ayrıştırılamayan HERHANGİ bir satır bütün okumayı null yapar (yarım liste gösterilmez).
 * IM-2: kaynak ya da hedef modeli bulunamayan kayıt listelenmez (kod uydurulmaz). Sıralama burada yapılmaz (`sorgu.ts`).
 */
export function iliskiSatirlariniCoz(iliskiHam: unknown, modelHam: unknown): readonly IliskiSatiri[] | null {
  if (!Array.isArray(iliskiHam)) return null
  const modeller = modelleriCoz(modelHam)
  if (modeller === null) return null
  const sonuc: IliskiSatiri[] = []
  for (const k of iliskiHam as unknown[]) {
    if (!nesneMi(k)) return null
    const { kaynak_model_id: kaynakId, hedef_model_id: hedefId, tur, sira } = k
    if (!metinMi(kaynakId) || kaynakId === '' || !metinMi(hedefId) || hedefId === '' || !iliskiTuruMu(tur)) return null
    if (typeof sira !== 'number' || !Number.isFinite(sira)) return null
    const kaynak = modeller.get(kaynakId)
    const hedef = modeller.get(hedefId)
    if (kaynak === undefined || hedef === undefined) continue
    sonuc.push({
      id: `${kaynakId}:${hedefId}:${tur}`,
      kaynakKodu: kaynak.kod,
      kaynakAdTr: kaynak.adTr,
      kaynakAdEn: kaynak.adEn,
      hedefKodu: hedef.kod,
      hedefAdTr: hedef.adTr,
      hedefAdEn: hedef.adEn,
      tur,
      sira,
    })
  }
  return sonuc
}

interface TaramaYaniti {
  data: unknown
  error: unknown
  count: number | null
}
type TaramaSonucu = { durum: 'tamam'; ham: unknown[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Bir tabloyu sayfa sayfa tarar; her çağrı tek `await`. Her sayfa toplanan satır sayısından başlar: sunucu sayfayı kesse de satır atlanmaz. */
async function sayfaliTara(cagri: (bas: number, son: number) => PromiseLike<TaramaYaniti>): Promise<TaramaSonucu> {
  const ham: unknown[] = []
  for (let s = 0; s < ILISKI_TARAMA_TAVANI; s += 1) {
    const bas = ham.length
    const { data, error, count } = await cagri(bas, bas + ILISKI_TARAMA_BOYU - 1)
    if (error) return nesneMi(error) && error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (!Array.isArray(data) || typeof count !== 'number') return { durum: 'olculemedi' }
    const sayfa: unknown[] = data
    ham.push(...sayfa)
    if (ham.length >= count) return { durum: 'tamam', ham }
    if (sayfa.length === 0) return { durum: 'olculemedi' }
  }
  return { durum: 'olculemedi' }
}

/**
 * Kiracının BÜTÜN ürün ilişkileri (ad ve kodlarla). `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner.
 * Hata ayrıntısı hiçbir yere yazılmaz; "kayıt yok" (`bos`), "okunamadı" (`olculemedi`) ve "yetkisiz" ayrıdır.
 */
export async function iliskileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, sinyal?: AbortSignal): Promise<IliskiOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const iliskiler = await sayfaliTara((bas, son) =>
      sinyalle(supabase.from('katalog_model_iliski').select(ILISKI_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('created_at', { ascending: true }).order('id', { ascending: true }).range(bas, son), sinyal),
    )
    if (iliskiler.durum !== 'tamam') return iliskiler
    if (iliskiler.ham.length === 0) return { durum: 'bos' }
    const modeller = await sayfaliTara((bas, son) =>
      sinyalle(supabase.from('katalog_model').select(MODEL_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, son), sinyal),
    )
    if (modeller.durum !== 'tamam') return modeller
    const satirlar = iliskiSatirlariniCoz(iliskiler.ham, modeller.ham)
    if (satirlar === null) return { durum: 'olculemedi' }
    // Kayıtlar vardı ama hiçbirinin iki ucu da çözülemedi (IM-2: modeli olmayan kayıt listelenmez): "kayıt yok" denmez, okunamadı sayılır.
    if (satirlar.length === 0) return { durum: 'olculemedi' }
    return { durum: 'tamam', satirlar }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/**
 * "Süzgece uyan N ilişkinin hepsini seç" (URN-435): liste sayfasıyla AYNI okuma (`iliskileriOku`, kiracı süzgeçli) ve AYNI süzgeç işlevi (`iliskiSuz` üzerinden `iliskiKimlikleri`);
 * yalnız kimlik döner. Kiracı yoksa sorgu atılmaz (`yetkisiz`); "kayıt yok" boş kimlik listesidir.
 */
export async function iliskiKimlikleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, durum: ListeDurumu, turAdi: (t: IliskiTuru) => string, sinyal?: AbortSignal): Promise<KimlikSonucu> {
  const okuma = await iliskileriOku(supabase, kiraciId, sinyal)
  if (okuma.durum === 'yetkisiz') return { ok: false, hata: 'yetkisiz' }
  if (okuma.durum === 'olculemedi') return { ok: false, hata: 'okunamadi' }
  if (okuma.durum === 'bos') return { ok: true, kimlikler: [] }
  return { ok: true, kimlikler: iliskiKimlikleri(okuma.satirlar, durum, turAdi) }
}
