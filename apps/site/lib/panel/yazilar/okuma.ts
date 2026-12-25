import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Yazılar okuma katmanı (TSR-262; şartname sartname-panelyazi YZ-3, YZ-4, C bölümü; prototip PanelYazi.dc.html 77-86). Servis kalıbı: ilk
 * parametre oturumlu istemci (kural 2), yönetici anahtarı yok, yazma yok.
 *
 * Canlı ölçüm (25 Aralık, katalog sorgusu): `icerik_yazi` üzerinde RLS açık ve TEK okuma politikası vardır: kiracı eşleşmesi + `durum = 'yayinda'`
 * (anon ve authenticated). Yönetici için ayrı okuma politikası yoktur; bu yüzden taslak ve arşiv yazıları bu ekranda GÖRÜNMEZ ve görünmüyor diye
 * "yok" denmez (ekran bunu söyler). `kaynak` kolonu authenticated için okunamaz; seçilmez (seçilirse bütün okuma hata verir). Durum kısıtı: taslak /
 * yayinda / arsiv; "zamanlı" canlı şemada yoktur (şartname E-3). Hata ayrıntısı log'a YAZILMAZ: çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider.
 */

export type YaziDurumu = 'taslak' | 'yayinda' | 'arsiv'

export interface YaziSatiri {
  id: string
  kod: string
  /** Türkçe başlık (zorunlu alan). */
  ad: string
  /** İngilizce başlık; yoksa boş dizge. */
  adEn: string
  durum: YaziDurumu
  /** Konu kodu (`raf`); yoksa boş dizge. */
  konu: string
  /** `gg.aa.yyyy` kaynağı: güncelleme tarihi, yoksa yayın tarihi (`YYYY-MM-DD`); ikisi de yoksa boş. */
  tarih: string
  /** İngilizce başlık ya da İngilizce adres yok (şartname E-8). */
  enEksik: boolean
}

export type YaziOkuma = { durum: 'tamam'; yazilar: readonly YaziSatiri[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const bosMu = (x: unknown): boolean => x === null || x === undefined || (metinMi(x) && x.trim() === '')
const tarihMi = (x: unknown): x is string => metinMi(x) && /^\d{4}-\d{2}-\d{2}$/.test(x)
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'
const DURUMLAR: readonly string[] = ['taslak', 'yayinda', 'arsiv']

/** Ayrıştırılamayan satır bütün okumayı `olculemedi` yapar (yarım liste göstermeyiz). Sıra: tarihe göre yeniden eskiye, eşitte kod. */
export function yazilariCoz(ham: unknown): readonly YaziSatiri[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: YaziSatiri[] = []
  for (const s of ham as unknown[]) {
    if (!nesneMi(s)) return null
    if (!metinMi(s.id) || s.id === '' || !metinMi(s.kod) || s.kod === '' || !metinMi(s.baslik_tr) || s.baslik_tr === '') return null
    if (!metinMi(s.durum) || !DURUMLAR.includes(s.durum)) return null
    if (!bosMu(s.raf) && !metinMi(s.raf)) return null
    if (!bosMu(s.baslik_en) && !metinMi(s.baslik_en)) return null
    if (!bosMu(s.slug_en) && !metinMi(s.slug_en)) return null
    if ((s.guncelleme_tarihi ?? null) !== null && !tarihMi(s.guncelleme_tarihi)) return null
    if ((s.yayin_tarihi ?? null) !== null && !tarihMi(s.yayin_tarihi)) return null
    sonuc.push({
      id: s.id,
      kod: s.kod,
      ad: s.baslik_tr,
      adEn: metinMi(s.baslik_en) ? s.baslik_en : '',
      durum: s.durum as YaziDurumu,
      konu: metinMi(s.raf) ? s.raf : '',
      tarih: tarihMi(s.guncelleme_tarihi) ? s.guncelleme_tarihi : tarihMi(s.yayin_tarihi) ? s.yayin_tarihi : '',
      enEksik: bosMu(s.baslik_en) || bosMu(s.slug_en),
    })
  }
  return sonuc.sort((a, b) => (a.tarih === b.tarih ? a.kod.localeCompare(b.kod) : a.tarih < b.tarih ? 1 : -1))
}

/** `YYYY-MM-DD` → `gg.aa.yyyy` (saat dilimi hesabı yok; boş tarih boş kalır). */
export function tarihiYaz(tarih: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tarih)
  return m === null ? '' : `${m[3]}.${m[2]}.${m[1]}`
}

const SAYFA_BOYUTU = 500
/** Kaçak döngü koruması: bu kadar sayfadan sonra okuma olculemedi olur (10 000 yazı gerçek dışıdır). */
const EN_COK_SAYFA = 20

type Tarama = { durum: 'tamam'; satirlar: readonly unknown[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/**
 * PostgREST tek yanıtta 1000 satırda SESSİZCE keser: yazılar 500'lük sayfalarla, benzersiz anahtar (id) sırasıyla taranır; bir sayfa düşerse okuma
 * düşer (yarım liste dönmez; eksik satır "yazı yok" gibi görünürdü).
 */
async function yazilariTara(supabase: SupabaseClient<Database>, kiraciId: string): Promise<Tarama> {
  const hepsi: unknown[] = []
  for (let sayfa = 0; sayfa < EN_COK_SAYFA; sayfa++) {
    const bas = sayfa * SAYFA_BOYUTU
    const yanit = await supabase
      .from('icerik_yazi')
      .select('id, kod, baslik_tr, baslik_en, slug_en, durum, raf, guncelleme_tarihi, yayin_tarihi')
      .eq('tenant_id', kiraciId)
      .order('id', { ascending: true })
      .range(bas, bas + SAYFA_BOYUTU - 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error || !Array.isArray(yanit.data)) return { durum: 'olculemedi' }
    hepsi.push(...(yanit.data as unknown[]))
    if (yanit.data.length < SAYFA_BOYUTU) return { durum: 'tamam', satirlar: hepsi }
  }
  return { durum: 'olculemedi' }
}

/**
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve HER sayfa sorgusunda `tenant_id` ile süzülür (veritabanı politikası ikinci kapıdır, URN-397).
 * Kiracı yoksa (`null`) hiçbir sorgu atılmaz ve `yetkisiz` döner; varsayılan kiracıya düşülmez.
 */
export async function yazilariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<YaziOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const tarama = await yazilariTara(supabase, kiraciId)
    if (tarama.durum !== 'tamam') return { durum: tarama.durum }
    const yazilar = yazilariCoz(tarama.satirlar)
    return yazilar === null ? { durum: 'olculemedi' } : { durum: 'tamam', yazilar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
