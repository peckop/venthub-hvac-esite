import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { urunDurumuMu, type UrunRpcParametreleri } from './esleme'
import { kaynakSinifi, type KartMaddeleri, type TeknikDeger, type TeknikSatiri, type UrunKarti, type UrunKartiOkuma } from './kart-tipleri'
import { urunleriOku } from './okuma'
import { teslimGunuMu } from './teslim-gun'
import type { UrunSatiri } from './tipler'

/**
 * Ürün kartı okuma katmanı (TSR-260 PR1; UK-1, VB-1..VB-23, HL-1..HL-4). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı
 * ve yazma yolu YOK. Yalnız iki okuma RPC'si çağrılır, ikisi de yetkiyi RPC içinde denetler (`katalog_yetki_coz`):
 *  1. `katalog_panel_model_liste` ile adresteki SKU kimliğe çözülür (SKU → id okuma RPC'si yoktur; liste RPC'si `p_ara` ile SKU'da arar). Arama parça
 *     eşleşmesidir (ILIKE %kod%), bu yüzden sonuç satırlarından SKU'su BİREBİR eşit olan seçilir. Aynı satır seri adı, marka adı, görsel sayısı, stok ve fiyat
 *     aralığını da taşır (okuma RPC'sinde bunlar yoktur, EV-10).
 *  2. `katalog_panel_model_oku(p_tenant, p_id)` yalnız `katalog_model` satırını döner (kaynak ve `updated_at` ham metni dahil).
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider. "Kayıt yok" ≠ "okunamadı" ≠ "yetkisiz" (HL-2..4).
 */

/** Adres kodu için üst sınır: sözlük araması 100 karakterle sınırlıdır (RPC 22023). */
const KOD_EN_COK = 100
/** Bir aramada en çok bakılan sayfa (sayfa başına 200 satır): bulunamayan ama sonucu çok olan arama "yok" sayılmaz, `olculemedi` olur. */
const EN_COK_SAYFA = 5
const SAYFA_BOYUTU = 200

export function kartKodGecerliMi(kod: string): boolean {
  if (kod.length < 1 || kod.length > KOD_EN_COK) return false
  // Denetim karakteri taşıyan kod hiçbir SKU olamaz.
  for (let i = 0; i < kod.length; i += 1) {
    const kodu = kod.charCodeAt(i)
    if (kodu < 0x20 || kodu === 0x7f) return false
  }
  return true
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x : null)
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
/** PostgREST `numeric` değerini sayı ya da metin olarak verebilir. */
const sayiVeyaNull = (x: unknown): number | null => {
  if (sayiMi(x)) return x
  if (metinMi(x) && x.trim() !== '' && Number.isFinite(Number(x))) return Number(x)
  return null
}

const UZUN_DEGER_SINIRI = 80

/** Teknik değer: boş/false → `null` (listelenmez, K7). Karmaşık değer (eğri, iç içe nesne) kısaltılmış JSON metnidir; ham anahtar aşamasında gizlenmez. */
function teknikDegeri(ham: unknown): TeknikDeger | null {
  if (metinMi(ham)) return ham.trim() === '' ? null : { tur: 'metin', metin: ham.trim() }
  if (sayiMi(ham)) return { tur: 'sayi', sayi: ham, birim: null }
  if (ham === true) return { tur: 'evet' }
  if (ham === null || ham === false || ham === undefined) return null
  if (Array.isArray(ham) && ham.length === 2 && sayiMi(ham[0]) && metinMi(ham[1])) {
    const birim = ham[1].trim()
    return { tur: 'sayi', sayi: ham[0], birim: birim === '' ? null : birim }
  }
  if (Array.isArray(ham) && ham.length === 0) return null
  if (nesneMi(ham) && Object.keys(ham).length === 0) return null
  const json = JSON.stringify(ham)
  if (json === undefined) return null
  return { tur: 'metin', metin: json.length > UZUN_DEGER_SINIRI ? `${json.slice(0, UZUN_DEGER_SINIRI)}…` : json }
}

function teknikCoz(ham: unknown): TeknikSatiri[] {
  if (!nesneMi(ham)) return []
  const satirlar: TeknikSatiri[] = []
  for (const anahtar of Object.keys(ham)) {
    const deger = teknikDegeri(ham[anahtar])
    if (deger !== null) satirlar.push({ anahtar, deger, ham: ham[anahtar] })
  }
  return satirlar
}

function maddelerCoz(ham: unknown): KartMaddeleri {
  if (ham === null || ham === undefined) return { bicim: 'yok' }
  if (!Array.isArray(ham)) return { bicim: 'taninmayan' }
  if (ham.length === 0) return { bicim: 'yok' }
  const maddeler: string[] = []
  for (const eleman of ham) {
    if (!metinMi(eleman)) return { bicim: 'taninmayan' }
    if (eleman.trim() !== '') maddeler.push(eleman)
  }
  return maddeler.length === 0 ? { bicim: 'yok' } : { bicim: 'dizi', maddeler }
}

/**
 * `katalog_panel_model_oku` satırı + aynı ürünün liste satırı → kart modeli. Zorunlu alanlardan biri bozuksa ya da kimlik/SKU liste satırıyla
 * uyuşmuyorsa `null`: yarım kart gösterilmez (çağıran `olculemedi` döner). `updated_at` HAM metin olarak taşınır (PR2 beklenen damgası).
 */
export function kartCoz(ham: unknown, satir: UrunSatiri): UrunKarti | null {
  if (!nesneMi(ham)) return null
  const { id, sku, ad_tr: adTr, durum, teklif_modu: teklifModu, updated_at: guncelleme } = ham
  if (!metinMi(id) || id === '' || id !== satir.id || !metinMi(sku) || sku !== satir.sku || !metinMi(adTr) || adTr === '') return null
  if (!urunDurumuMu(durum) || typeof teklifModu !== 'boolean' || !metinMi(guncelleme) || guncelleme === '') return null
  const kdv = sayiVeyaNull(ham.kdv_orani)
  if (kdv === null) return null
  return {
    id,
    sku,
    modelKodu: metinVeyaNull(ham.model_kodu),
    adTr,
    adEn: metinVeyaNull(ham.ad_en),
    kisaAciklamaTr: metinVeyaNull(ham.kisa_aciklama_tr),
    kisaAciklamaEn: metinVeyaNull(ham.kisa_aciklama_en),
    maddeler: maddelerCoz(ham.ekstra),
    durum,
    teklifModu,
    kdvOrani: kdv,
    teslimGun: teslimGunuMu(ham.teslim_gun) ? ham.teslim_gun : null,
    kaynak: kaynakSinifi(ham.kaynak),
    guncelleme,
    slugEn: metinVeyaNull(ham.slug_en),
    aileId: metinVeyaNull(ham.aile_id) ?? satir.aileId,
    seriAd: satir.aileAdTr,
    markaAd: satir.markaAd,
    gorselSayisi: satir.gorselSayisi,
    turAdTr: satir.turAdTr ?? null,
    turAdEn: satir.turAdEn ?? null,
    fiyat: satir.fiyat,
    teknik: teknikCoz(ham.teknik),
  }
}

type Cozum = { durum: 'tamam'; satir: UrunSatiri } | { durum: 'yok' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

function aramaParametreleri(kod: string, sayfa: number): UrunRpcParametreleri {
  return {
    p_ara: kod,
    p_durum: null,
    p_kaynak: null,
    p_aile_id: null,
    p_fotosuz: null,
    p_teklif_modu: null,
    p_sirala: 'sku',
    p_yon: 'asc',
    p_sayfa: sayfa,
    p_boyut: SAYFA_BOYUTU,
  }
}

/** SKU → liste satırı (kimlik dahil). Tam eşleşme ilk sayfalarda yoksa en çok `EN_COK_SAYFA` sayfa taranır; sonuç daha çoksa `olculemedi`, yoksa `yok`. */
async function skuCoz(supabase: SupabaseClient<Database>, kiraciId: string, kod: string): Promise<Cozum> {
  for (let sayfa = 1; sayfa <= EN_COK_SAYFA; sayfa += 1) {
    const okuma = await urunleriOku(supabase, kiraciId, aramaParametreleri(kod, sayfa))
    if (okuma.durum === 'bos') return { durum: 'yok' }
    if (okuma.durum !== 'tamam') return okuma
    const bulunan = okuma.sayfa.satirlar.find((s) => s.sku === kod)
    if (bulunan !== undefined) return { durum: 'tamam', satir: bulunan }
    if (sayfa * SAYFA_BOYUTU >= okuma.sayfa.toplam) return { durum: 'yok' }
  }
  return { durum: 'olculemedi' }
}

/**
 * Adresteki SKU'dan ürün kartı (HL-1..HL-4). `kiraciId` null ise (belirteçte kiracı yok) RPC çağrılmaz, `yetkisiz` döner.
 * Geçersiz kod ağa çıkmadan `yok`. Okuma RPC'si NULL dönerse (satır yok ya da başka kiracı) `yok`: ikisi ayırt edilemez, veri sızdırılmaz (HL-2).
 */
export async function urunKartiniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, kod: string): Promise<UrunKartiOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  if (!kartKodGecerliMi(kod)) return { durum: 'yok' }
  const cozum = await skuCoz(supabase, kiraciId, kod)
  if (cozum.durum !== 'tamam') return cozum
  try {
    const { data, error } = await supabase.rpc('katalog_panel_model_oku', { p_tenant: kiraciId, p_id: cozum.satir.id })
    if (error !== null) return error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (data === null) return { durum: 'yok' }
    const kart = kartCoz(data, cozum.satir)
    return kart === null ? { durum: 'olculemedi' } : { durum: 'tamam', kart }
  } catch {
    return { durum: 'olculemedi' }
  }
}
