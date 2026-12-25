import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { BINA_SIRASI } from '@/lib/katalog/sayfa/anasayfa-mahal'

import type { BinaSekmesi, RehberYazisi, SekmeOkuma, YaziOkuma } from './tipler'

/**
 * Panel › Katalog içeriği okuma katmanı (URN-379; şartname KI-6, KI-7). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok,
 * YAZMA YOK. Okuma politikaları `uygulama_mahal_okuma_yayinda` ve `icerik_yazi_okuma_yayinda`'dır (anon + authenticated, kiracı süzgeci politikada, yalnız `durum = 'yayinda'`
 * satırlar görünür: taslak ve arşiv yazı bu ekranda GÖRÜNMEZ, yönetici politikası yoktur). Kolonlar M2 §11 kolon grant'inin alt kümesidir (`kaynak` iç kolon, seçilmez; `grant.test.ts` ölçer).
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" (boş dizi), "okunamadı" ve "yetkisiz" ayrı durumlardır.
 * Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve HER sorguda `tenant_id` ile süzülür (veritabanı politikası ikinci kapıdır, URN-397); kiracı yoksa (`null`)
 * hiçbir sorgu atılmaz ve `yetkisiz` döner, varsayılan kiracıya düşülmez.
 * PostgREST tek yanıtta 1000 satırda SESSİZCE keser: okuma 500'lük sayfalarla, benzersiz son anahtar (`id`) dahil tam sırayla taranır; bir sayfa düşerse okuma düşer (yarım liste dönmez).
 */

const SAYFA_BOYUTU = 500
/** Kaçak döngü koruması: bu kadar sayfadan sonra okuma `olculemedi` olur (10 000 satır bu iki tablo için gerçek dışıdır). */
const EN_COK_SAYFA = 20

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

type SayfaYaniti = PromiseLike<{ data: unknown; error: unknown }>
type Tarama = { durum: 'tamam'; satirlar: readonly unknown[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Sayfa sayfa tarar; ilk hatada durur. */
async function tara(sayfaOku: (bas: number, son: number) => SayfaYaniti): Promise<Tarama> {
  const hepsi: unknown[] = []
  for (let sayfa = 0; sayfa < EN_COK_SAYFA; sayfa++) {
    const bas = sayfa * SAYFA_BOYUTU
    const yanit = await sayfaOku(bas, bas + SAYFA_BOYUTU - 1)
    if (yetkisizMi(yanit.error)) return { durum: 'yetkisiz' }
    if (yanit.error || !Array.isArray(yanit.data)) return { durum: 'olculemedi' }
    hepsi.push(...(yanit.data as unknown[]))
    if (yanit.data.length < SAYFA_BOYUTU) return { durum: 'tamam', satirlar: hepsi }
  }
  return { durum: 'olculemedi' }
}

function binaSirasi(a: BinaSekmesi, b: BinaSekmesi): number {
  const i = (BINA_SIRASI as readonly string[]).indexOf(a.kod)
  const j = (BINA_SIRASI as readonly string[]).indexOf(b.kod)
  return (i < 0 ? BINA_SIRASI.length : i) - (j < 0 ? BINA_SIRASI.length : j) || a.kod.localeCompare(b.kod)
}

/**
 * Bina sekmeleri (prototip `mahaller.filter(tip !== 'mekan')`, sitenin `mahalVerisi` kuralıyla aynı): `mekan` satırları çıkar, sıra sitenin bina sırasıdır
 * (`BINA_SIRASI`, listede olmayan sona, koda göre). Ayrıştırılamayan satır bütün okumayı `null` yapar (yarım liste göstermeyiz).
 */
export function sekmeleriCoz(ham: unknown): readonly BinaSekmesi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: BinaSekmesi[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h)) return null
    const { id, kod, tip, ad_tr: adTr, ad_en: adEn } = h
    if (!metinMi(id) || id === '' || !metinMi(kod) || kod === '' || !metinMi(tip) || !metinMi(adTr)) return null
    if (adEn !== null && adEn !== undefined && !metinMi(adEn)) return null
    if (tip === 'mekan') continue
    sonuc.push({ id, kod, adTr, adEn: metinMi(adEn) ? adEn : null })
  }
  return sonuc.sort(binaSirasi)
}

/** Ayrıştırılamayan yazı satırı bütün okumayı `null` yapar. Sıra sorgudan gelir (sitenin liste sırası), burada değişmez. */
export function yazilariCoz(ham: unknown): readonly RehberYazisi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: RehberYazisi[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h)) return null
    const { id, kod, raf, baslik_tr: baslik, yayin_tarihi: tarih, durum } = h
    if (!metinMi(id) || id === '' || !metinMi(kod) || kod === '' || !metinMi(baslik) || baslik === '' || !metinMi(durum)) return null
    if (raf !== null && raf !== undefined && !metinMi(raf)) return null
    if (tarih !== null && tarih !== undefined && !metinMi(tarih)) return null
    sonuc.push({ id, kod, raf: metinMi(raf) && raf !== '' ? raf : null, baslik, yayinTarihi: metinMi(tarih) && tarih !== '' ? tarih : null, gorunur: durum === 'yayinda' })
  }
  return sonuc
}

export async function sekmeleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<SekmeOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const tarama = await tara((bas, son) =>
      supabase.from('uygulama_mahal').select('id, kod, tip, ad_tr, ad_en').eq('tenant_id', kiraciId).order('kod', { ascending: true }).order('id', { ascending: true }).range(bas, son),
    )
    if (tarama.durum !== 'tamam') return { durum: tarama.durum }
    const sekmeler = sekmeleriCoz(tarama.satirlar)
    return sekmeler === null ? { durum: 'olculemedi' } : { durum: 'tamam', sekmeler }
  } catch {
    return { durum: 'olculemedi' }
  }
}

/**
 * Bilgi Merkezi yazı listesi: `tur = 'rehber'` (sitenin rehber listesiyle aynı küme). Sıra sitenin liste sırasıdır (`lib/yazi/liste.ts` `yaziSirala`): güncelleme tarihi azalan,
 * tarihsiz sonda, eşitte kod artan; `id` sayfa sınırında satır atlatmasın diye son anahtardır.
 */
export async function yazilariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<YaziOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const tarama = await tara((bas, son) =>
      supabase
        .from('icerik_yazi')
        .select('id, kod, raf, baslik_tr, yayin_tarihi, durum')
        .eq('tenant_id', kiraciId)
        .eq('tur', 'rehber')
        .order('guncelleme_tarihi', { ascending: false, nullsFirst: false })
        .order('kod', { ascending: true })
        .order('id', { ascending: true })
        .range(bas, son),
    )
    if (tarama.durum !== 'tamam') return { durum: tarama.durum }
    const yazilar = yazilariCoz(tarama.satirlar)
    return yazilar === null ? { durum: 'olculemedi' } : { durum: 'tamam', yazilar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
