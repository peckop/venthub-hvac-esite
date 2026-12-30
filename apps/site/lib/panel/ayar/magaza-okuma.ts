import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { satisKipiOku } from '@/lib/kip/satis-kipi'

/**
 * Panel › Mağaza ayarları okuma katmanı (TSR-263; şartname MagazaAyar sekme 2-4: MA-9..MA-16, MM-9). Servis kalıbı: ilk parametre oturumlu istemci
 * (kural 2); yönetici anahtarı ve yazma yolu YOK. Veri `firma_ayar` tablosunda `alan = 'magaza'` satırıdır (kiracı kapsamlı, `deger jsonb`);
 * anahtar sözlüğü ve tür/sınır kısıtı migration `20261224170000_firma_ayar_firma_magaza_bayi.sql` içindedir ve burada AYNEN yinelenir.
 *
 * "Tanımlı değil" YALNIZ kaydı olmayan alandır: değer `null`. Kayıt yoksa ya da anahtar yoksa varsayılan UYGULANMAZ (varsayılan gerçek değer gibi
 * görünürdü); tipi ya da sınırı tutmayan değer de `null`a düşer, ekran kırılmaz; bilinmeyen anahtar atılır. "Kayıt yok" ≠ "okunamadı" ≠ "yetkisiz":
 * son ikisi ayrı durumlardır ve hiçbir zaman boş kayıt gibi gösterilmez. Hata ayrıntısı (mesaj) log'a YAZILMAZ.
 *
 * SATIŞ AÇIK MI (MM-9): `magaza.satis_kipi` yalnız panelin İSTEK kaydıdır ve satışı açmaz. Satışın açık olup olmadığı yalnız `satis_kipi_oku()` RPC'sinden
 * gelir (`lib/kip/satis-kipi.ts`, tek okuma noktası; fail-closed). İkisi ayrı okunur ve ayrı gösterilir.
 */

export const SATIS_ISTEKLERI = ['teklif', 'satis', 'ikisi'] as const
export type SatisIstegi = (typeof SATIS_ISTEKLERI)[number]

export const FIYAT_GOSTERIMLERI = ['kdv_dahil', 'kdv_haric', 'gizli'] as const
export type FiyatGosterimi = (typeof FIYAT_GOSTERIMLERI)[number]

export const STOK_BILGILERI = ['goster', 'sor', 'gizle'] as const
export type StokBilgisi = (typeof STOK_BILGILERI)[number]

export const MONTAJ_DURUMLARI = ['var', 'yok'] as const
export type MontajDurumu = (typeof MONTAJ_DURUMLARI)[number]

export const TAKSITLER = [1, 3, 6, 9, 12] as const
export type Taksit = (typeof TAKSITLER)[number]

export const KARGO_MODELLERI = ['sabit', 'esik', 'agirlik'] as const
export type KargoModeli = (typeof KARGO_MODELLERI)[number]

/** Her alan `null` = kayıtta yok (Tanımlı değil). */
export interface MagazaAyari {
  /** MA-9: istek kaydı (satışı açmaz, MM-9). */
  satisIstegi: SatisIstegi | null
  fiyatGosterimi: FiyatGosterimi | null
  stokBilgisi: StokBilgisi | null
  montaj: MontajDurumu | null
  /** MA-11 */
  kartAcik: boolean | null
  taksitAzami: Taksit | null
  havaleAcik: boolean | null
  iban: string | null
  aliciAdi: string | null
  /** MA-12 */
  kargoModeli: KargoModeli | null
  kargoUcreti: number | null
  ucretsizKargoSiniri: number | null
  kargoKgBasi: number | null
  kargoTaban: number | null
  teslimSuresiYazisi: string | null
  kargoAgirlikSiniri: number | null
  /** MA-13 */
  teslimatKargo: boolean | null
  teslimatMagaza: boolean | null
  teslimatNakliye: boolean | null
  /** MA-14, MA-16 */
  kisaTanitim: string | null
  siteBasligi: string | null
  aramaAciklamasi: string | null
  /** OPS-988: yeni seri açarken marka zorunlu mu (`seri_marka_zorunlu`). `null` = kayıt yok ya da okunamadı: veritabanı da ZORUNLU sayar (fail-closed), ekran açık gösterir. */
  seriMarkaZorunlu: boolean | null
}

/** Hiçbir alanın kaydı yok. */
export const MAGAZA_BOS: MagazaAyari = {
  satisIstegi: null,
  fiyatGosterimi: null,
  stokBilgisi: null,
  montaj: null,
  kartAcik: null,
  taksitAzami: null,
  havaleAcik: null,
  iban: null,
  aliciAdi: null,
  kargoModeli: null,
  kargoUcreti: null,
  ucretsizKargoSiniri: null,
  kargoKgBasi: null,
  kargoTaban: null,
  teslimSuresiYazisi: null,
  kargoAgirlikSiniri: null,
  teslimatKargo: null,
  teslimatMagaza: null,
  teslimatNakliye: null,
  kisaTanitim: null,
  siteBasligi: null,
  aramaAciklamasi: null,
  seriMarkaZorunlu: null,
}

export type MagazaOkuma =
  | { durum: 'tamam'; ayar: MagazaAyari; /** false: `magaza` satırı yok, her alan "Tanımlı değil". */ kayitVar: boolean; /** `magaza` satırının `updated_at` ham metni (yazma kilidi); satır yoksa null. */ damga: string | null }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'

/** Veritabanı kısıtının metin sınırı: 1..en çok karakter (`S~n`). */
function metin(ham: Record<string, unknown>, anahtar: string, enCok: number): string | null {
  const d = ham[anahtar]
  // Kod noktası sayılır (DB `char_length` ile aynı); `.length` UTF-16 birimi sayar.
  return metinMi(d) && d.length >= 1 && Array.from(d).length <= enCok ? d : null
}

function secenek<T extends string>(ham: Record<string, unknown>, anahtar: string, secenekler: readonly T[]): T | null {
  const d = ham[anahtar]
  return secenekler.find((s) => s === d) ?? null
}

function mantiksal(ham: Record<string, unknown>, anahtar: string): boolean | null {
  const d = ham[anahtar]
  return typeof d === 'boolean' ? d : null
}

/** Sonlu sayı, `alt..ust` kapalı aralıkta (`N~alt~ust`). */
function sayi(ham: Record<string, unknown>, anahtar: string, ust: number): number | null {
  const d = ham[anahtar]
  return typeof d === 'number' && Number.isFinite(d) && d >= 0 && d <= ust ? d : null
}

/** IBAN biçimi (kısıtın düzenli ifadesi): `TR` + 2 hane + 5 dörtlü + 2 hane, boşluk isteğe bağlı. */
const IBAN_BICIMI = /^TR[0-9]{2}( ?[0-9]{4}){5} ?[0-9]{2}$/

function ibanDegeri(ham: Record<string, unknown>): string | null {
  const d = ham.iban
  return metinMi(d) && d.length <= 200 && IBAN_BICIMI.test(d) ? d : null
}

function taksit(ham: Record<string, unknown>): Taksit | null {
  const d = ham.taksit_azami
  return TAKSITLER.find((t) => t === d) ?? null
}

/**
 * Ham `firma_ayar` satırları → kayıtlı değerler. Yalnız `alan = 'magaza'` satırı okunur; satır şekli bozuksa (nesne değil) yok sayılır, yinelenen
 * alan varsa ilki geçerlidir. `kayitVar`: geçerli bir `magaza` nesnesi bulundu mu.
 */
export function magazaAyariniCoz(satirlar: readonly unknown[]): { ayar: MagazaAyari; kayitVar: boolean } {
  let ham: Record<string, unknown> | null = null
  for (const satir of satirlar) {
    if (!nesneMi(satir) || satir.alan !== 'magaza' || !nesneMi(satir.deger)) continue
    ham = satir.deger
    break
  }
  if (ham === null) return { ayar: MAGAZA_BOS, kayitVar: false }
  const ayar: MagazaAyari = {
    satisIstegi: secenek(ham, 'satis_kipi', SATIS_ISTEKLERI),
    fiyatGosterimi: secenek(ham, 'fiyat_gosterimi', FIYAT_GOSTERIMLERI),
    stokBilgisi: secenek(ham, 'stok_bilgisi', STOK_BILGILERI),
    montaj: secenek(ham, 'montaj', MONTAJ_DURUMLARI),
    kartAcik: mantiksal(ham, 'kart_acik'),
    taksitAzami: taksit(ham),
    havaleAcik: mantiksal(ham, 'havale_acik'),
    iban: ibanDegeri(ham),
    aliciAdi: metin(ham, 'alici_adi', 200),
    kargoModeli: secenek(ham, 'kargo_modeli', KARGO_MODELLERI),
    kargoUcreti: sayi(ham, 'kargo_ucreti', 100_000),
    ucretsizKargoSiniri: sayi(ham, 'ucretsiz_kargo_siniri', 1_000_000_000),
    kargoKgBasi: sayi(ham, 'kargo_kg_basi', 100_000),
    kargoTaban: sayi(ham, 'kargo_taban', 100_000),
    teslimSuresiYazisi: metin(ham, 'teslim_suresi_yazisi', 200),
    kargoAgirlikSiniri: sayi(ham, 'kargo_agirlik_siniri', 10_000),
    teslimatKargo: mantiksal(ham, 'teslimat_kargo'),
    teslimatMagaza: mantiksal(ham, 'teslimat_magaza'),
    teslimatNakliye: mantiksal(ham, 'teslimat_nakliye'),
    kisaTanitim: metin(ham, 'kisa_tanitim', 500),
    siteBasligi: metin(ham, 'site_basligi', 120),
    aramaAciklamasi: metin(ham, 'arama_aciklamasi', 300),
    seriMarkaZorunlu: mantiksal(ham, 'seri_marka_zorunlu'),
  }
  return { ayar, kayitVar: true }
}

/**
 * Oturumlu istemciyle `firma_ayar` `magaza` satırını okur. `kiraciId` null ise (belirteçte kiracı yok) sorgu atılmaz, `yetkisiz` döner. Hata kodu
 * 42501 ise `yetkisiz`; başka hata, geçersiz cevap ya da fırlatma `olculemedi`. RLS reddi PostgREST'te çoğu kez boş küme görünür: bu durumda
 * `kayitVar: false` ile "Tanımlı değil" çizilir (okuma yetkisi olmayanın zaten panel kapısından geçemeyeceği varsayımı, Firma bilgileri ile aynı).
 */
export async function magazaAyariniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<MagazaOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const { data, error } = await supabase.from('firma_ayar').select('alan, deger, updated_at').eq('tenant_id', kiraciId).in('alan', ['magaza'])
    if (error !== null) return error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (!Array.isArray(data)) return { durum: 'olculemedi' }
    const { ayar, kayitVar } = magazaAyariniCoz(data)
    // Yazma kilidi (OPS-988): okunan `magaza` satırının `updated_at` HAM metni; satır yoksa null.
    const damga = data.find((s) => s.alan === 'magaza')?.updated_at
    return { durum: 'tamam', ayar, kayitVar, damga: kayitVar && typeof damga === 'string' && damga !== '' ? damga : null }
  } catch {
    return { durum: 'olculemedi' }
  }
}

export type SatisAcikOkuma = { durum: 'tamam'; acik: boolean } | { durum: 'olculemedi' }

/**
 * MM-9: satışın AÇIK olup olmadığı yalnız `satis_kipi_oku()` RPC'sinden (tek okuma noktası `satisKipiOku`, fail-closed). İstek kaydı (`satisIstegi`)
 * bu sonucu hiçbir koşulda değiştirmez. RPC hatası, zaman aşımı ya da bozuk cevap `olculemedi`; sayfa kırılmaz, yalnız ilgili kutu okunamadı der.
 */
export async function satisAcikMiOku(supabase: SupabaseClient<Database>): Promise<SatisAcikOkuma> {
  try {
    const kip = await satisKipiOku(supabase)
    return { durum: 'tamam', acik: kip.acik }
  } catch {
    return { durum: 'olculemedi' }
  }
}
