import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { urunDurumuMu, urunSuzgecVar, type UrunRpcParametreleri } from './esleme'
import type { SeriOkuma, SeriSecenegi, UrunFiyati, UrunOkuma, UrunSatiri } from './tipler'

/**
 * Ürünler okuma katmanı (UL-48..UL-57, UL-56). Servis kalıbı: ilk parametre oturumlu istemci (kural 2); yönetici anahtarı yok.
 * `katalog_panel_model_liste` üretilmiş veritabanı tiplerinde YOK (migration 20261224220000; `supabase:gen` bekliyor): RPC bu dosyada
 * kendi açık arayüzüyle sarılır ve dönüşü çalışma zamanında doğrulanır (`any` yok). Tipler yenilenince `RpcIstemcisi` kalkar.
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider. "Kayıt yok" ile "okunamadı" ayrıdır.
 */

interface RpcSonucu {
  data: unknown
  error: { code?: string } | null
}
interface RpcIstemcisi {
  rpc(ad: string, argumanlar: Record<string, unknown>): PromiseLike<RpcSonucu>
}

/** Tek sarmalama noktası: üretilmiş tipler henüz RPC adını bilmiyor. */
const rpcIstemcisi = (supabase: SupabaseClient<Database>): RpcIstemcisi => supabase as unknown as RpcIstemcisi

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

async function sayfaOku(supabase: SupabaseClient<Database>, kiraciId: string, p: UrunRpcParametreleri, sayfa: number): Promise<Cagri> {
  try {
    const { data, error } = await rpcIstemcisi(supabase).rpc('katalog_panel_model_liste', { p_tenant: kiraciId, ...p, p_sayfa: sayfa })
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

/**
 * Seri süzgeci seçenekleri (UL-38, AS-9): `katalog_aile` tablosundan (yönetici okuma politikası, RLS) tek okuma, ada göre sıralı.
 * Kayıt gelmezse ya da hata olursa süzgeç çizilmez; bu liste hatası ürün listesini bozmaz.
 */
export async function serileriOku(supabase: SupabaseClient<Database>): Promise<SeriOkuma> {
  try {
    const { data, error } = await supabase.from('katalog_aile').select('id, ad_tr, durum').order('ad_tr', { ascending: true })
    if (error || data === null || !Array.isArray(data)) return { durum: 'olculemedi' }
    const seriler: SeriSecenegi[] = []
    for (const k of data as unknown[]) {
      if (!nesneMi(k) || !metinMi(k.id) || !metinMi(k.ad_tr) || k.ad_tr === '') continue
      seriler.push({ deger: k.id, ad: k.ad_tr })
    }
    return { durum: 'tamam', seriler }
  } catch {
    return { durum: 'olculemedi' }
  }
}
