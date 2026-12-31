import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { urunDurumuMu } from '@/lib/panel/urunler/esleme'

import type { Dil } from '@/lib/dil'
import { sinyalle } from '@/lib/panel/liste/sinyal'
import type { KimlikSonucu, ListeDurumu } from '@/lib/panel/liste/tipler'

import { gorselKimlikleri, satirlariKur } from './sorgu'
import { FOTO_TURLERI, type FotoTuru, type GorselKaydi, type GorselModeli, type GorselOkuma, type GorselSatiri } from './tipler'

/**
 * Panel › Mağaza › Görseller okuma katmanı (URN-386). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YALNIZ GET (select);
 * hiçbir yazma, RPC ya da depolama çağrısı yoktur. Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider:
 * "kayıt yok" ile "okunamadı" ayrıdır. Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve HER sorguda `tenant_id` ile süzülür;
 * kiracı yoksa hiçbir sorgu atılmaz.
 *
 * Okuma yetkisi: `katalog_model_gorsel_okuma_yonetici` ve `katalog_model_okuma_yonetici` (20261224220000_panel_okuma_yetkisi.sql; taslak ve arşiv dahil).
 * Seçilen kolonlar canlıda `authenticated`'a açık kolon düzeyi SELECT'in alt kümesidir (m2 `katalog_tablolar`; `kaynak` iç kolondur, OKUNMAZ ve çizilmez;
 * okuma.test.ts migration'dan ölçer). Gömülü ilişki (`katalog_model(...)`) kullanılmaz: model adları ayrı, kiracı süzgeçli taramayla gelir.
 *
 * PostgREST tek yanıtta en çok 1000 satır döner ve sessiz keser: iki tablo da SAYFALI taranır (`count: exact`, kimliğe göre sıralı, her sayfa önceki
 * toplanan satır sayısından başlar, bu yüzden sunucu sayfayı 1000'den küçük keserse satır atlanmaz). Tavana (30 sayfa) varılırsa ya da toplanan satır
 * sayısı bildirilen toplama ulaşmazsa sonuç `olculemedi`dir (eksik liste doğru gibi gösterilmez).
 */

export const GORSEL_OKUNAN_KOLONLAR = {
  katalog_model_gorsel: ['id', 'tenant_id', 'model_id', 'yol', 'foto_turu', 'sira', 'alt_tr', 'alt_en', 'durum', 'created_at'],
  katalog_model: ['id', 'tenant_id', 'sku', 'ad_tr', 'ad_en'],
} as const

export const GORSEL_SECIM = 'id, model_id, yol, foto_turu, sira, alt_tr, alt_en, durum, created_at'
const MODEL_SECIM = 'id, sku, ad_tr, ad_en'
/** Tek taramada istenen sayfa boyu (PostgREST tavanı 1000) ve en çok sayfa sayısı (30.000 satır). */
export const TARAMA_SAYFA_BOYU = 1000
export const TARAMA_SAYFA_TAVANI = 30

type Hata = { durum: 'yetkisiz' } | { durum: 'olculemedi' }
const YETKISIZ: Hata = { durum: 'yetkisiz' }
const OLCULEMEDI: Hata = { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) ? x : null)
const fotoTuruMu = (x: unknown): x is FotoTuru => typeof x === 'string' && (FOTO_TURLERI as readonly string[]).includes(x)
const hataDurumu = (hata: unknown): Hata => (nesneMi(hata) && hata.code === '42501' ? YETKISIZ : OLCULEMEDI)

interface TaramaYaniti {
  data: unknown
  error: unknown
  count: number | null
}

/** Bir tabloyu sayfa sayfa tarar; her çağrı tek `await` (yeniden deneme yok, istek sayısı bellidir). */
async function sayfaliTara(cagri: (bas: number, son: number) => PromiseLike<TaramaYaniti>): Promise<{ durum: 'tamam'; ham: unknown[] } | Hata> {
  const ham: unknown[] = []
  for (let s = 0; s < TARAMA_SAYFA_TAVANI; s += 1) {
    const bas = ham.length
    const { data, error, count } = await cagri(bas, bas + TARAMA_SAYFA_BOYU - 1)
    if (error) return hataDurumu(error)
    if (!Array.isArray(data) || typeof count !== 'number') return OLCULEMEDI
    const sayfa: unknown[] = data
    ham.push(...sayfa)
    if (ham.length >= count) return { durum: 'tamam', ham }
    // Toplam henüz dolmadı ama sayfa boş geldi: tablo okuma sırasında değişti ya da sunucu keserek yanıtladı. Eksik liste doğru gibi gösterilmez.
    if (sayfa.length === 0) return OLCULEMEDI
  }
  return OLCULEMEDI
}

/** Bir `katalog_model_gorsel` satırını çözer (ürün kartı da kullanır: tek çözücü). Şekil bozuksa `null`. */
export function kayitCoz(ham: unknown): GorselKaydi | null {
  if (!nesneMi(ham)) return null
  const { id, model_id: modelId, yol, foto_turu: fotoTuru, sira, durum, created_at: olusturma } = ham
  if (!metinMi(id) || id === '' || !metinMi(modelId) || modelId === '' || !metinMi(yol) || !fotoTuruMu(fotoTuru) || !urunDurumuMu(durum) || !metinMi(olusturma)) return null
  if (typeof sira !== 'number' || !Number.isFinite(sira)) return null
  return { id, modelId, yol, fotoTuru, sira, altTr: metinVeyaNull(ham.alt_tr), altEn: metinVeyaNull(ham.alt_en), durum, olusturma }
}

function modelCoz(ham: unknown): GorselModeli | null {
  if (!nesneMi(ham)) return null
  const { id, sku, ad_tr: adTr } = ham
  if (!metinMi(id) || id === '' || !metinMi(sku) || sku === '' || !metinMi(adTr)) return null
  return { id, sku, adTr, adEn: metinVeyaNull(ham.ad_en) }
}

/**
 * Kiracının bütün model görselleri ve bağ kurulan modelleri. `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner.
 * Kayıt yoksa `tamam` ve boş liste döner (ikinci tarama atılmaz). Çözülemeyen satır okumayı `olculemedi` yapar (sessiz atlama yok).
 */
export async function gorselleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, sinyal?: AbortSignal): Promise<GorselOkuma> {
  if (kiraciId === null) return YETKISIZ
  try {
    const gorseller = await sayfaliTara((bas, son) =>
      sinyalle(supabase.from('katalog_model_gorsel').select(GORSEL_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, son), sinyal),
    )
    if (gorseller.durum !== 'tamam') return gorseller
    const kayitlar: GorselKaydi[] = []
    for (const h of gorseller.ham) {
      const k = kayitCoz(h)
      if (k === null) return OLCULEMEDI
      kayitlar.push(k)
    }
    if (kayitlar.length === 0) return { durum: 'tamam', kayitlar, modeller: new Map() }

    const modelTarama = await sayfaliTara((bas, son) =>
      sinyalle(supabase.from('katalog_model').select(MODEL_SECIM, { count: 'exact' }).eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, son), sinyal),
    )
    if (modelTarama.durum !== 'tamam') return modelTarama
    const modeller = new Map<string, GorselModeli>()
    for (const h of modelTarama.ham) {
      const m = modelCoz(h)
      if (m === null) return OLCULEMEDI
      modeller.set(m.id, m)
    }
    return { durum: 'tamam', kayitlar, modeller }
  } catch {
    return OLCULEMEDI
  }
}

/**
 * "Süzgece uyan N görselin hepsini seç" (URN-435): liste sayfasıyla AYNI okuma (`gorselleriOku`, kiracı süzgeçli) ve AYNI süzgeç işlevi (`gorselSuz` üzerinden `gorselKimlikleri`);
 * yalnız kimlik döner. Arama alanları (model adı/kodu, dosya adı, alt metin) dilden bağımsızdır; dil yalnız kart adresi içindir ve süzgeci etkilemez. Kiracı yoksa sorgu atılmaz (`yetkisiz`).
 */
export async function gorselKimlikleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, durum: ListeDurumu, sinyal?: AbortSignal): Promise<KimlikSonucu> {
  const okuma = await gorselleriOku(supabase, kiraciId, sinyal)
  if (okuma.durum === 'yetkisiz') return { ok: false, hata: 'yetkisiz' }
  if (okuma.durum === 'olculemedi') return { ok: false, hata: 'okunamadi' }
  return { ok: true, kimlikler: gorselKimlikleri(satirlariKur(okuma.kayitlar, okuma.modeller, 'tr'), durum) }
}

/**
 * Seçili görsellerin satırları (URN-435, seçili dışa aktarma). Listenin KENDİ okuması (`gorselleriOku`: kiracı süzgeçli, sayfalı tam tarama) kullanılır ve satırlar kimlikle seçilir;
 * seçim süzgeçle kesişmez, başka kiracının kimliği bu taramada yoktur. Tarama okunamadıysa (tavan, hata) eksik dosya verilmez (`olculemedi`).
 */
export async function seciliGorselleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, kimlikler: readonly string[], dil: Dil, sinyal?: AbortSignal): Promise<{ durum: 'tamam'; kayitlar: readonly GorselSatiri[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }> {
  const okuma = await gorselleriOku(supabase, kiraciId, sinyal)
  if (okuma.durum !== 'tamam') return okuma
  const aranan = new Set(kimlikler.map((k) => k.toLowerCase()))
  return { durum: 'tamam', kayitlar: satirlariKur(okuma.kayitlar.filter((k) => aranan.has(k.id.toLowerCase())), okuma.modeller, dil) }
}
