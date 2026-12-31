import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sinyalle } from '@/lib/panel/liste/sinyal'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'

import { agacCoz, type KategoriAgaci } from './agac'
import { SUZGEC_RPC_HAZIR, urunDurumuMu, type UrunRpcParametreleri, urunSuzgecVar } from './esleme'
import { teslimGunuMu } from './teslim-gun'
import type { SeriOkuma, SeriSecenegi, UrunFiyati, UrunOkuma, UrunSatiri } from './tipler'

/**
 * Ürünler okuma katmanı (UL-48..UL-57, UL-56). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı yok.
 * `katalog_panel_model_liste` üretilmiş veritabanı tiplerindedir (`Database['public']['Functions']`): argümanlar tipli verilir, tip
 * iddiası (`as`) yoktur. Dönüş `Json` olduğundan şekli çalışma zamanında doğrulanır (`any` yok). Boş (null) süzgeç parametreleri
 * GÖNDERİLMEZ: üretilmiş tipte isteğe bağlı alanlar `null` kabul etmez ve RPC'nin varsayılanı zaten null'dır.
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider. "Kayıt yok" ile "okunamadı" ayrıdır.
 */

type ListeArgumanlari = Database['public']['Functions']['katalog_panel_model_liste']['Args']

/**
 * RPC argümanları: kiracı, sıralama, sayfa ve yalnız dolu süzgeçler. A2 süzgeçleri (`p_grup`, `p_tur`, `p_marka`, `p_stok`) YALNIZ `rpcHazir`
 * açıkken ve dolu ise girer: bugünkü canlı imza onları tanımaz (PGRST202). Üretilmiş tip #3807 sonrası yenilenince bu satır tipli olur.
 */
export function rpcArgumanlari(kiraciId: string, p: UrunRpcParametreleri, sayfa: number, rpcHazir: boolean = SUZGEC_RPC_HAZIR): ListeArgumanlari {
  const { p_grup: grup, p_tur: tur, p_marka: marka, p_stok: stok } = p
  const yeni = rpcHazir
    ? {
        ...(grup === undefined || grup === null ? {} : { p_grup: grup }),
        ...(tur === undefined || tur === null ? {} : { p_tur: tur }),
        ...(marka === undefined || marka === null ? {} : { p_marka: marka }),
        ...(stok === undefined || stok === null ? {} : { p_stok: stok }),
      }
    : {}
  return {
    ...yeni,
    p_tenant: kiraciId,
    p_sirala: p.p_sirala,
    p_yon: p.p_yon,
    p_sayfa: sayfa,
    p_boyut: p.p_boyut,
    ...(p.p_ara === null ? {} : { p_ara: p.p_ara }),
    ...(p.p_durum === null ? {} : { p_durum: p.p_durum }),
    ...(p.p_aile_id === null ? {} : { p_aile_id: p.p_aile_id }),
    ...(p.p_fotosuz === null ? {} : { p_fotosuz: p.p_fotosuz }),
  }
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x !== '' ? x : null)
/** PostgREST `numeric` değerini sayı ya da metin olarak verebilir. */
const sayiVeyaNull = (x: unknown): number | null => {
  if (sayiMi(x)) return x
  if (metinMi(x) && x.trim() !== '' && Number.isFinite(Number(x))) return Number(x)
  return null
}

function fiyatCoz(ham: unknown): UrunFiyati | null {
  if (!nesneMi(ham)) return null
  return { min: sayiVeyaNull(ham.min), max: sayiVeyaNull(ham.max), paraBirimi: metinVeyaNull(ham.para_birimi) }
}

type EkAlanlar = Partial<Pick<UrunSatiri, 'markaId' | 'turId' | 'turAdTr' | 'turAdEn' | 'grupId' | 'grupAdTr' | 'grupAdEn' | 'gorselUrl' | 'barkod' | 'dusukStokEsigi' | 'teslimGun'>>

/** Küçük resim adresi yalnız tam `https://` ise geçer (UL-10; `javascript:`, göreli ve boş adres elenir). */
export function gorselAdresiCoz(ham: unknown): string | null {
  if (!metinMi(ham)) return null
  try {
    const u = new URL(ham)
    return u.protocol === 'https:' && u.hostname !== '' ? ham : null
  } catch {
    return null
  }
}

/**
 * ALT-442 A2 satır alanları. Yanıtta anahtar YOKSA sonuçta da yoktur (bugünkü RPC: ekran "Henüz açık değil" hücresinde kalır);
 * anahtar varsa değer ya da `null` (gerçekten boş) olur.
 */
export function ekAlanlariCoz(ham: Record<string, unknown>): EkAlanlar {
  const ek: EkAlanlar = {}
  if ('marka_id' in ham) ek.markaId = metinVeyaNull(ham.marka_id)
  if ('tur_id' in ham) ek.turId = metinVeyaNull(ham.tur_id)
  if ('tur_ad_tr' in ham) ek.turAdTr = metinVeyaNull(ham.tur_ad_tr)
  if ('tur_ad_en' in ham) ek.turAdEn = metinVeyaNull(ham.tur_ad_en)
  if ('grup_id' in ham) ek.grupId = metinVeyaNull(ham.grup_id)
  if ('grup_ad_tr' in ham) ek.grupAdTr = metinVeyaNull(ham.grup_ad_tr)
  if ('grup_ad_en' in ham) ek.grupAdEn = metinVeyaNull(ham.grup_ad_en)
  if ('gorsel_url' in ham) ek.gorselUrl = gorselAdresiCoz(ham.gorsel_url)
  if ('barkod' in ham) ek.barkod = metinVeyaNull(ham.barkod)
  if ('dusuk_stok_esigi' in ham) ek.dusukStokEsigi = sayiVeyaNull(ham.dusuk_stok_esigi)
  if ('teslim_gun' in ham) ek.teslimGun = teslimGunuMu(ham.teslim_gun) ? ham.teslim_gun : null
  return ek
}

/** Ayrıştırılamayan satır `null`: bütün dönüş `olculemedi` olur (yarım liste göstermeyiz). */
function satirCoz(ham: unknown): UrunSatiri | null {
  if (!nesneMi(ham)) return null
  const { id, sku, ad_tr: adTr, durum, teklif_modu: teklifModu } = ham
  if (!metinMi(id) || id === '' || !metinMi(sku) || !metinMi(adTr) || !urunDurumuMu(durum) || typeof teklifModu !== 'boolean') return null
  const gorsel = sayiVeyaNull(ham.gorsel_sayisi)
  if (gorsel === null) return null
  return {
    id,
    sku,
    modelKodu: metinVeyaNull(ham.model_kodu),
    adTr,
    adEn: metinVeyaNull(ham.ad_en),
    aileId: metinVeyaNull(ham.aile_id),
    aileAdTr: metinVeyaNull(ham.aile_ad_tr),
    markaAd: metinVeyaNull(ham.marka_ad),
    durum,
    teklifModu,
    kdvOrani: sayiVeyaNull(ham.kdv_orani),
    gorselSayisi: gorsel,
    stokAdedi: sayiVeyaNull(ham.stok_adedi),
    fiyat: fiyatCoz(ham.fiyat),
    ...ekAlanlariCoz(ham),
  }
}

interface CozulenSayfa {
  satirlar: UrunSatiri[]
  toplam: number
  sayfa: number
  boyut: number
}

function sayfaCoz(ham: unknown): CozulenSayfa | null {
  if (!nesneMi(ham)) return null
  const toplam = sayiVeyaNull(ham.toplam)
  const sayfa = sayiVeyaNull(ham.sayfa)
  const boyut = sayiVeyaNull(ham.boyut)
  if (toplam === null || sayfa === null || boyut === null || boyut < 1 || !Array.isArray(ham.satirlar)) return null
  const satirlar: UrunSatiri[] = []
  for (const s of ham.satirlar) {
    const satir = satirCoz(s)
    if (satir === null) return null
    satirlar.push(satir)
  }
  return { satirlar, toplam, sayfa, boyut }
}

type Cagri = { durum: 'tamam'; sayfa: CozulenSayfa } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

async function sayfaOku(supabase: SupabaseClient<Database>, kiraciId: string, p: UrunRpcParametreleri, sayfa: number, sinyal?: AbortSignal): Promise<Cagri> {
  try {
    const { data, error } = await sinyalle(supabase.rpc('katalog_panel_model_liste', rpcArgumanlari(kiraciId, p, sayfa)), sinyal)
    if (error !== null) return error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    const cozulen = sayfaCoz(data)
    return cozulen === null ? { durum: 'olculemedi' } : { durum: 'tamam', sayfa: cozulen }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/**
 * Bir sayfa model satırı. `kiraciId` null ise (belirteçte kiracı yok) RPC çağrılmaz, `yetkisiz` döner (UL-50).
 * Sayfa taşması (UL-55): RPC sayfayı kıstırmaz; sayfa > 1, satır yok ve toplam > 0 ise son sayfa bir kez daha okunur ve gerçek sayfa döner.
 */
export async function urunleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, p: UrunRpcParametreleri): Promise<UrunOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  let sonuc = await sayfaOku(supabase, kiraciId, p, p.p_sayfa)
  if (sonuc.durum !== 'tamam') return sonuc
  let sayfa = sonuc.sayfa
  if (sayfa.satirlar.length === 0 && sayfa.toplam > 0 && p.p_sayfa > 1) {
    const son = Math.max(1, Math.ceil(sayfa.toplam / p.p_boyut))
    sonuc = await sayfaOku(supabase, kiraciId, p, son)
    if (sonuc.durum !== 'tamam') return sonuc
    sayfa = sonuc.sayfa
  }
  if (sayfa.toplam === 0 && !urunSuzgecVar(p)) return { durum: 'bos' }
  return { durum: 'tamam', sayfa }
}

/** "Hepsini seç" kimlik okuması: RPC'nin en büyük sayfa boyu (p_boyut 1-200) ve en çok sayfa sayısı. */
export const KIMLIK_SAYFA_BOYU = 200
/**
 * 50 × 200 = 10.000 kimlik. Gerekçe: canlı katalog yaklaşık 1.300 model (yaklaşık 8 kat pay); en kötü durumda 50 sıralı RPC çağrısı bir sunucu eylemi için kabul edilebilir.
 * Üst sınır aşılırsa ilk 10.000 kimlik döner ve `kesildi` işaretlenir (ekran açıkça söyler); eksik liste "tam" gibi sunulmaz.
 */
export const KIMLIK_SAYFA_TAVANI = 50

/**
 * "Süzgece uyan N satırın hepsini seç" (URN-435): LİSTENİN KENDİ süzgeci (`rpcArgumanlari`, aynı `p`) ile yalnız model kimlikleri toplanır; satır verisi kullanılmaz.
 * Kiracı yoksa RPC çağrılmaz (`yetkisiz`). Yetki RPC içindedir (`katalog_yetki_coz`). Sıra ve süzgeç `p`'den gelir; kimlikler tekilleştirilir (okuma sırasında satır kayarsa yinelenen sayılmaz).
 */
export async function urunKimlikleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, p: UrunRpcParametreleri, sinyal?: AbortSignal): Promise<KimlikSonucu> {
  if (kiraciId === null) return { ok: false, hata: 'yetkisiz' }
  const sorgu: UrunRpcParametreleri = { ...p, p_boyut: KIMLIK_SAYFA_BOYU }
  const kimlikler = new Set<string>()
  let toplam = 0
  for (let sayfa = 1; sayfa <= KIMLIK_SAYFA_TAVANI; sayfa += 1) {
    const sonuc = await sayfaOku(supabase, kiraciId, sorgu, sayfa, sinyal)
    if (sonuc.durum === 'yetkisiz') return { ok: false, hata: 'yetkisiz' }
    if (sonuc.durum !== 'tamam') return { ok: false, hata: 'okunamadi' }
    toplam = sonuc.sayfa.toplam
    for (const s of sonuc.sayfa.satirlar) kimlikler.add(s.id)
    // Son sayfa: toplam doldu ya da sayfa boş/kısa geldi.
    if (sonuc.sayfa.satirlar.length < KIMLIK_SAYFA_BOYU || sayfa * KIMLIK_SAYFA_BOYU >= toplam) return { ok: true, kimlikler: [...kimlikler] }
  }
  return { ok: true, kimlikler: [...kimlikler], kesildi: toplam > KIMLIK_SAYFA_TAVANI * KIMLIK_SAYFA_BOYU }
}

/** Seçili dışa aktarma taraması: en çok sayfa sayısı (125 × 200 = 25.000 model); kiracının modeli bunu aşarsa okuma `olculemedi` (eksik dosya verilmez). */
export const SECILI_TARAMA_TAVANI = 125

/**
 * Seçili modellerin satırları (URN-435, seçili dışa aktarma). Seçilen kimlik KÜMESİ süzgeçle kesişmez (süzgeç dışı satırlar da dosyaya girer).
 * GEREKÇE (neden RPC taraması): `katalog_panel_model_liste` kimlik süzgeci almaz ve satır şekli (fiyat aralığı, stok, görsel sayısı, aile/marka adı) tablolardan yeniden
 * kurulursa listeyle ayrışır; yeni RPC ya da migration da yasak. Bu yüzden listenin KENDİ RPC'si süzgeçsiz, ada göre 200'lük sayfalarla taranır ve satırlar kimlikle seçilir:
 * sütunlar listeyle aynı veriden gelir, yetki RPC içindedir (`katalog_yetki_coz`), kiracı `p_tenant` + belirteç denetimidir (başka kiracının satırı RPC'den çıkmaz).
 * Seçilen kimliklerin hepsi bulununca tarama erken biter. Sayfa tavanına varılır ama kimlikler bulunamadıysa, sayfa hatası olursa ya da toplam tavanı aşarsa `olculemedi`.
 */
export async function seciliUrunleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, kimlikler: readonly string[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; kayitlar: readonly UrunSatiri[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  const aranan = new Set(kimlikler.map((k) => k.toLowerCase()))
  const bulunan = new Map<string, UrunSatiri>()
  const p: UrunRpcParametreleri = { p_ara: null, p_durum: null, p_kaynak: null, p_aile_id: null, p_fotosuz: null, p_teklif_modu: null, p_sirala: 'sku', p_yon: 'asc', p_sayfa: 1, p_boyut: KIMLIK_SAYFA_BOYU }
  for (let sayfa = 1; sayfa <= SECILI_TARAMA_TAVANI; sayfa += 1) {
    const sonuc = await sayfaOku(supabase, kiraciId, p, sayfa, sinyal)
    if (sonuc.durum === 'yetkisiz') return { durum: 'yetkisiz' }
    if (sonuc.durum !== 'tamam') return { durum: 'olculemedi' }
    // Ucuz erken ret (pahalı eylem): küme tarama tavanından büyükse (ilk sayfa toplamı) tarama başlamaz; uydurma kimlikle 125 sayfa gezdirilemez.
    if (sayfa === 1 && sonuc.sayfa.toplam > SECILI_TARAMA_TAVANI * KIMLIK_SAYFA_BOYU) return { durum: 'olculemedi' }
    for (const s of sonuc.sayfa.satirlar) if (aranan.has(s.id.toLowerCase())) bulunan.set(s.id, s)
    if (bulunan.size >= aranan.size) break
    if (sonuc.sayfa.satirlar.length < KIMLIK_SAYFA_BOYU || sayfa * KIMLIK_SAYFA_BOYU >= sonuc.sayfa.toplam) return { durum: 'tamam', kayitlar: [...bulunan.values()] }
  }
  // Döngü kimliklerin hepsi bulunduğu için (break) ya da tavana varıldığı için çıktı: tavana varıldıysa ve kümenin kalanı okunmadıysa eksik dosya verilmez.
  return bulunan.size >= aranan.size ? { durum: 'tamam', kayitlar: [...bulunan.values()] } : { durum: 'olculemedi' }
}

/**
 * Seri süzgeci seçenekleri (UL-38, AS-9): `katalog_aile` tablosundan (yönetici okuma politikası, RLS) tek okuma, ada göre sıralı.
 * Kayıt gelmezse ya da hata olursa süzgeç çizilmez; bu liste hatası ürün listesini bozmaz.
 */
export async function serileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<SeriOkuma> {
  // URN-382: kiracı yoksa sorgu atılmaz (varsayılan kiracıya düşülmez); açık süzgeç RLS'in ikinci kapısıdır.
  if (kiraciId === null) return { durum: 'olculemedi' }
  try {
    const seriler: SeriSecenegi[] = []
    // PostgREST 1000 satırda sessiz keser: 500'lük sayfalar birleşir; tavan aşılırsa eksik liste sunulmaz.
    for (let sayfa = 0; sayfa < SERI_EN_COK_SAYFA; sayfa += 1) {
      const bas = sayfa * SERI_SAYFA_BOYU
      const { data, error } = await supabase
        .from('katalog_aile')
        .select('id, ad_tr, durum')
        .eq('tenant_id', kiraciId)
        .order('ad_tr', { ascending: true })
        .order('id', { ascending: true })
        .range(bas, bas + SERI_SAYFA_BOYU - 1)
      if (error || data === null || !Array.isArray(data)) return { durum: 'olculemedi' }
      for (const k of data as unknown[]) {
        if (!nesneMi(k) || !metinMi(k.id) || !metinMi(k.ad_tr) || k.ad_tr === '') continue
        seriler.push({ deger: k.id, ad: k.ad_tr })
      }
      if (data.length < SERI_SAYFA_BOYU) return { durum: 'tamam', seriler }
    }
    return { durum: 'olculemedi' }
  } catch {
    return { durum: 'olculemedi' }
  }
}

const SERI_SAYFA_BOYU = 500
const SERI_EN_COK_SAYFA = 20

/**
 * Süzgeç ağacı (ALT-442 A3, UR-5): `katalog_panel_kategori_agaci(p_tenant)` tek çağrı. Kiracı yoksa, hata olursa ya da şekil bozuksa `null` döner:
 * Grup, Tür, Marka ve Stok blokları bugünkü "Henüz açık değil" gövdesinde kalır, ürün listesi bozulmaz. Hata ayrıntısı sızmaz.
 */
export async function agaciOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<KategoriAgaci | null> {
  if (kiraciId === null) return null
  try {
    const { data, error } = await supabase.rpc('katalog_panel_kategori_agaci', { p_tenant: kiraciId })
    if (error !== null) return null
    return agacCoz(data)
  } catch {
    return null
  }
}
