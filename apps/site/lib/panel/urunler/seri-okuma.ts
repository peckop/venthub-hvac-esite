import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sinyalle } from '@/lib/panel/liste/sinyal'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'

import { urunDurumuMu } from './esleme'
import { type SeriSorgusu, seriSuzgecVar } from './seri-esleme'
import type { SeriListeOkuma, SeriSatiri } from './seri-tipler'

/**
 * Panel › Ürünler › Seri seviyesi okuma katmanı (URN-380; şartname UR-8, UM-2). Servis kalıbı: ilk parametre oturumlu istemci (kural 2),
 * yönetici anahtarı yok, YALNIZ GET (select), hiçbir yazma ya da RPC çağrısı yok. Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız
 * `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" ile "okunamadı" ayrıdır. Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`)
 * ve her sorguda `tenant_id` ile süzülür; yoksa hiçbir okuma yapılmaz.
 *
 * Okuma yetkisi: `katalog_aile_okuma_yonetici`, `katalog_model_okuma_yonetici`, `katalog_marka_okuma_yonetici` (20261224220000_panel_okuma_yetkisi.sql;
 * taslak ve arşiv dahil). `katalog_kategori` için yönetici politikası YOKTUR: yayında olmayan kategori görünmez ve Tür "tanımsız" kalır.
 * Seçilen kolonlar m2'deki kolon düzeyi SELECT'in alt kümesidir (seri-okuma.test.ts migration'dan ölçer; `kaynak` ve `%_kaynak` iç kolondur, okunmaz).
 *
 * Sayfalama DB'dedir (`count: exact` + `range`). Model sayısı satır satır DEĞİL: sayfadaki seri kimlikleriyle TEK akış
 * (`katalog_model.aile_id in (...)`, kimliğe göre sıralı 500'lük sayfalar, en çok 10 sayfa). Tavan aşılırsa sayı eksik olurdu: `olculemedi` (sessiz kesme yok).
 * Gömülü `count` kullanılmaz (anonim istemcide 42501 verir).
 */

export const SERI_OKUNAN_KOLONLAR = {
  katalog_aile: ['id', 'tenant_id', 'kod', 'seri_kodu', 'ad_tr', 'ad_en', 'durum', 'marka_id', 'kategori_id'],
  katalog_model: ['id', 'tenant_id', 'aile_id'],
  katalog_marka: ['id', 'tenant_id', 'ad'],
  katalog_kategori: ['id', 'tenant_id', 'ad_tr', 'ad_en'],
} as const

const SERI_SECIM = 'id, kod, seri_kodu, ad_tr, ad_en, durum, marka_id, kategori_id'
/** Model sayımı sayfası ve tavanı (PostgREST 1000'de sessiz keser; 500'lük sayfa güvenli). */
export const MODEL_SAYFA_BOYU = 500
export const MODEL_SAYFA_TAVANI = 10
/** Marka adıyla aramada marka listesi bu sınıra ulaşırsa kesilmiş olabilir: `olculemedi`. */
export const MARKA_ARAMA_SINIRI = 1000

type Hata = { durum: 'yetkisiz' } | { durum: 'olculemedi' }
const YETKISIZ: Hata = { durum: 'yetkisiz' }
const OLCULEMEDI: Hata = { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x !== '' ? x : null)
const hataDurumu = (hata: unknown): Hata => (nesneMi(hata) && hata.code === '42501' ? YETKISIZ : OLCULEMEDI)

/** Arama metnini PostgREST `or` söz dizimine ve `ilike` joker karakterlerine karşı temizler (virgül, parantez, tırnak, `%`, `*`, `\` boşluğa döner). */
export function aramaMetni(ara: string): string {
  return ara.replace(/[%_*\\,()"]/g, ' ').replace(/\s+/g, ' ').trim()
}

async function markaFiltresi(supabase: SupabaseClient<Database>, kiraciId: string, metin: string, sinyal?: AbortSignal): Promise<{ durum: 'tamam'; kimlikler: string[] } | Hata> {
  const { data, error } = await sinyalle(supabase.from('katalog_marka').select('id').eq('tenant_id', kiraciId).ilike('ad', `%${metin}%`).limit(MARKA_ARAMA_SINIRI), sinyal)
  if (error) return hataDurumu(error)
  if (!Array.isArray(data) || data.length >= MARKA_ARAMA_SINIRI) return OLCULEMEDI
  const dizi: unknown[] = data
  const kimlikler: string[] = []
  for (const k of dizi) {
    if (!nesneMi(k) || !metinMi(k.id) || k.id === '') return OLCULEMEDI
    kimlikler.push(k.id)
  }
  return { durum: 'tamam', kimlikler }
}

/** `or` süzgeci: seri adı (TR/EN), kod, seri kodu ve MARKA ADI. Arama metni boşsa süzgeç yok. */
async function aramaFiltresi(supabase: SupabaseClient<Database>, kiraciId: string, ara: string | null, sinyal?: AbortSignal): Promise<{ durum: 'tamam'; filtre: string | null } | Hata> {
  const metin = ara === null ? '' : aramaMetni(ara)
  if (metin === '') {
    // Yalnız özel karakterden oluşan arama listeyi süzgeçsiz bırakmaz: hiçbir satırla eşleşmeyen süzgeç (id hiçbir zaman null değildir).
    return { durum: 'tamam', filtre: ara !== null && ara.trim() !== '' ? 'id.is.null' : null }
  }
  const marka = await markaFiltresi(supabase, kiraciId, metin, sinyal)
  if (marka.durum !== 'tamam') return marka
  const parcalar = ['ad_tr', 'ad_en', 'kod', 'seri_kodu'].map((kolon) => `${kolon}.ilike."%${metin}%"`)
  if (marka.kimlikler.length > 0) parcalar.push(`marka_id.in.(${marka.kimlikler.join(',')})`)
  return { durum: 'tamam', filtre: parcalar.join(',') }
}

function seriSorgusuKur(supabase: SupabaseClient<Database>, kiraciId: string, p: SeriSorgusu, filtre: string | null, secim: string = SERI_SECIM) {
  // Liste sayfası ve "hepsini seç" kimlik okuması AYNI süzgeç ve sıra kurucusunu kullanır (URN-435); yalnız seçilen kolonlar farklıdır.
  let q = supabase.from('katalog_aile').select(secim, { count: 'exact' }).eq('tenant_id', kiraciId)
  if (p.durum !== null) q = q.eq('durum', p.durum)
  if (filtre !== null) q = q.or(filtre)
  const artan = p.yon === 'asc'
  // Görünen ad dile göre (UZUN ad: ad_tr / ad_en); aynı ad iki kez olabileceğinden kimlik son anahtardır (sayfalar kararlı).
  if (p.dil === 'en') q = q.order('ad_en', { ascending: artan, nullsFirst: false })
  q = q.order('ad_tr', { ascending: artan })
  return q.order('id', { ascending: true })
}

type SayfaCagrisi = { durum: 'tamam'; ham: unknown[]; toplam: number } | { durum: 'tasma' } | Hata

async function sayfaOku(supabase: SupabaseClient<Database>, kiraciId: string, p: SeriSorgusu, filtre: string | null, bas: number, adet: number): Promise<SayfaCagrisi> {
  const { data, error, count } = await seriSorgusuKur(supabase, kiraciId, p, filtre).range(bas, bas + adet - 1)
  if (error) return error.code === 'PGRST103' ? { durum: 'tasma' } : hataDurumu(error)
  if (!Array.isArray(data) || typeof count !== 'number') return OLCULEMEDI
  const ham: unknown[] = data
  return { durum: 'tamam', ham, toplam: count }
}

/** `seriKimlikleriOku` sayfa boyu (PostgREST tavanı 1000) ve en çok sayfa sayısı (10.000 seri); aşılırsa ilk 10.000 döner ve `kesildi` işaretlenir. */
export const KIMLIK_SAYFA_BOYU = 1000
export const KIMLIK_SAYFA_TAVANI = 10

/**
 * "Süzgece uyan N seriyi seç" (URN-435): listenin kendi arama ve durum süzgeci (`aramaFiltresi` + `seriSorgusuKur`) ile yalnız kimlikler, liste sırasıyla.
 * Kiracı yoksa sorgu atılmaz (`yetkisiz`); hata ayrıntısı sızmaz.
 */
export async function seriKimlikleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, p: SeriSorgusu, sinyal?: AbortSignal): Promise<KimlikSonucu> {
  if (kiraciId === null) return { ok: false, hata: 'yetkisiz' }
  try {
    const arama = await aramaFiltresi(supabase, kiraciId, p.ara, sinyal)
    if (arama.durum === 'yetkisiz') return { ok: false, hata: 'yetkisiz' }
    if (arama.durum !== 'tamam') return { ok: false, hata: 'okunamadi' }
    const kimlikler: string[] = []
    for (let s = 0; s < KIMLIK_SAYFA_TAVANI; s += 1) {
      const bas = s * KIMLIK_SAYFA_BOYU
      const { data, error, count } = await sinyalle(seriSorgusuKur(supabase, kiraciId, p, arama.filtre, 'id').range(bas, bas + KIMLIK_SAYFA_BOYU - 1), sinyal)
      if (error) return hataDurumu(error) === YETKISIZ ? { ok: false, hata: 'yetkisiz' } : { ok: false, hata: 'okunamadi' }
      if (!Array.isArray(data) || typeof count !== 'number') return { ok: false, hata: 'okunamadi' }
      const dizi: unknown[] = data
      for (const k of dizi) {
        if (!nesneMi(k) || !metinMi(k.id) || k.id === '') return { ok: false, hata: 'okunamadi' }
        kimlikler.push(k.id)
      }
      if (dizi.length < KIMLIK_SAYFA_BOYU || kimlikler.length >= count) return { ok: true, kimlikler }
    }
    return { ok: true, kimlikler, kesildi: true }
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

type HamSatir =Omit<SeriSatiri, 'markaAd' | 'turAdTr' | 'turAdEn' | 'modelSayisi'> & { markaId: string | null; kategoriId: string | null }

function satirCoz(ham: unknown): HamSatir | null {
  if (!nesneMi(ham)) return null
  const { id, kod, ad_tr: adTr, durum } = ham
  if (!metinMi(id) || id === '' || !metinMi(kod) || !metinMi(adTr) || adTr === '' || !urunDurumuMu(durum)) return null
  return { id, kod, seriKodu: metinVeyaNull(ham.seri_kodu), adTr, adEn: metinVeyaNull(ham.ad_en), durum, markaId: metinVeyaNull(ham.marka_id), kategoriId: metinVeyaNull(ham.kategori_id) }
}

/** Sayfadaki seri kimlikleri için model sayıları: tek akış, kimliğe göre sıralı sayfalar. Tavan aşılırsa `olculemedi`. */
async function modelSayilari(supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; sayilar: Map<string, number> } | Hata> {
  const sayilar = new Map<string, number>(kimlikler.map((k) => [k, 0]))
  for (let s = 0; s < MODEL_SAYFA_TAVANI; s += 1) {
    const bas = s * MODEL_SAYFA_BOYU
    const { data, error } = await sinyalle(
      supabase
        .from('katalog_model')
        .select('aile_id')
        .eq('tenant_id', kiraciId)
        .in('aile_id', [...kimlikler])
        .order('id', { ascending: true })
        .range(bas, bas + MODEL_SAYFA_BOYU - 1),
      sinyal,
    )
    if (error) return hataDurumu(error)
    if (!Array.isArray(data)) return OLCULEMEDI
    const dizi: unknown[] = data
    for (const k of dizi) {
      const aile = nesneMi(k) ? k.aile_id : undefined
      const onceki = typeof aile === 'string' ? sayilar.get(aile) : undefined
      if (typeof aile !== 'string' || onceki === undefined) return OLCULEMEDI
      sayilar.set(aile, onceki + 1)
    }
    if (dizi.length < MODEL_SAYFA_BOYU) return { durum: 'tamam', sayilar }
  }
  return OLCULEMEDI
}

async function markaAdlari(supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; adlar: Map<string, string> } | Hata> {
  const adlar = new Map<string, string>()
  if (kimlikler.length === 0) return { durum: 'tamam', adlar }
  const { data, error } = await sinyalle(supabase.from('katalog_marka').select('id, ad').eq('tenant_id', kiraciId).in('id', [...kimlikler]), sinyal)
  if (error) return hataDurumu(error)
  if (!Array.isArray(data)) return OLCULEMEDI
  const dizi: unknown[] = data
  for (const k of dizi) {
    if (!nesneMi(k) || !metinMi(k.id) || !metinMi(k.ad)) return OLCULEMEDI
    adlar.set(k.id, k.ad)
  }
  return { durum: 'tamam', adlar }
}

async function turAdlari(supabase: SupabaseClient<Database>, kiraciId: string, kimlikler: readonly string[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; adlar: Map<string, { tr: string; en: string | null }> } | Hata> {
  const adlar = new Map<string, { tr: string; en: string | null }>()
  if (kimlikler.length === 0) return { durum: 'tamam', adlar }
  const { data, error } = await sinyalle(supabase.from('katalog_kategori').select('id, ad_tr, ad_en').eq('tenant_id', kiraciId).in('id', [...kimlikler]), sinyal)
  if (error) return hataDurumu(error)
  if (!Array.isArray(data)) return OLCULEMEDI
  const dizi: unknown[] = data
  for (const k of dizi) {
    if (!nesneMi(k) || !metinMi(k.id) || !metinMi(k.ad_tr)) return OLCULEMEDI
    adlar.set(k.id, { tr: k.ad_tr, en: metinVeyaNull(k.ad_en) })
  }
  return { durum: 'tamam', adlar }
}

const benzersiz = (liste: ReadonlyArray<string | null>): string[] => [...new Set(liste.filter((x): x is string => x !== null))]

/**
 * Bir sayfa seri satırı. `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner.
 * Sayfa taşması: adres sayfası toplamı aşarsa (PGRST103 ya da boş sayfa ve toplam > 0) son sayfa bir kez daha okunur ve gerçek sayfa döner.
 */
export async function serileriListele(supabase: SupabaseClient<Database>, kiraciId: string | null, p: SeriSorgusu): Promise<SeriListeOkuma> {
  if (kiraciId === null) return YETKISIZ
  try {
    const arama = await aramaFiltresi(supabase, kiraciId, p.ara)
    if (arama.durum !== 'tamam') return arama
    const { filtre } = arama

    let sayfa = p.sayfa
    let okuma = await sayfaOku(supabase, kiraciId, p, filtre, (sayfa - 1) * p.boyut, p.boyut)
    const tasti = okuma.durum === 'tasma' || (okuma.durum === 'tamam' && okuma.ham.length === 0 && okuma.toplam > 0 && p.sayfa > 1)
    if (tasti) {
      let toplam = 0
      if (okuma.durum === 'tamam') toplam = okuma.toplam
      else {
        const say = await sayfaOku(supabase, kiraciId, p, filtre, 0, 1)
        if (say.durum !== 'tamam') return say.durum === 'tasma' ? OLCULEMEDI : say
        toplam = say.toplam
      }
      sayfa = Math.max(1, Math.ceil(toplam / p.boyut))
      okuma = await sayfaOku(supabase, kiraciId, p, filtre, (sayfa - 1) * p.boyut, p.boyut)
    }
    if (okuma.durum === 'tasma') return OLCULEMEDI
    if (okuma.durum !== 'tamam') return okuma

    const satirlar: HamSatir[] = []
    for (const h of okuma.ham) {
      const s = satirCoz(h)
      if (s === null) return OLCULEMEDI
      satirlar.push(s)
    }
    if (okuma.toplam === 0 && !seriSuzgecVar(p)) return { durum: 'bos' }
    if (satirlar.length === 0) return { durum: 'tamam', sayfa: { satirlar: [], toplam: okuma.toplam, sayfa, boyut: p.boyut } }

    const sonuc = await satirlariZenginlestir(supabase, kiraciId, satirlar)
    if (sonuc.durum !== 'tamam') return sonuc
    return { durum: 'tamam', sayfa: { satirlar: sonuc.satirlar, toplam: okuma.toplam, sayfa, boyut: p.boyut } }
  } catch {
    return OLCULEMEDI
  }
}

/** Ham seri satırlarına marka adı, tür adı ve model sayısını ekler (liste sayfası ve seçili dışa aktarma AYNI işlevi kullanır). */
async function satirlariZenginlestir(supabase: SupabaseClient<Database>, kiraciId: string, satirlar: readonly HamSatir[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; satirlar: SeriSatiri[] } | Hata> {
  const [modeller, markalar, turler] = await Promise.all([
    modelSayilari(supabase, kiraciId, satirlar.map((s) => s.id), sinyal),
    markaAdlari(supabase, kiraciId, benzersiz(satirlar.map((s) => s.markaId)), sinyal),
    turAdlari(supabase, kiraciId, benzersiz(satirlar.map((s) => s.kategoriId)), sinyal),
  ])
  if (modeller.durum !== 'tamam') return modeller
  if (markalar.durum !== 'tamam') return markalar
  if (turler.durum !== 'tamam') return turler

  const sonuc: SeriSatiri[] = satirlar.map(({ markaId, kategoriId, ...s }) => {
    const tur = kategoriId === null ? undefined : turler.adlar.get(kategoriId)
    return { ...s, markaAd: markaId === null ? null : (markalar.adlar.get(markaId) ?? null), turAdTr: tur?.tr ?? null, turAdEn: tur?.en ?? null, modelSayisi: modeller.sayilar.get(s.id) ?? 0 }
  })
  return { durum: 'tamam', satirlar: sonuc }
}

/** Seçili dışa aktarma: kimlik parçası boyu (`in (...)` adres uzunluğu) ve parça içi seri sayısı tavanı. */
const SECILI_PARCA = 100

/**
 * Seçili serilerin satırları (URN-435): `katalog_aile` kimlikle, KİRACI süzgeçli (`tenant_id`) ve 100'lük parçalarla okunur; süzgeçle kesişmez. Marka, tür ve model sayısı liste sayfasıyla
 * AYNI işlevden (`satirlariZenginlestir`) gelir. Bulunamayan kimlik (başka kiracının, silinmiş) sessizce düşer. Bozuk satır, hata ya da tavan aşımı `olculemedi` (eksik dosya verilmez).
 */
export async function seciliSerileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null, kimlikler: readonly string[], sinyal?: AbortSignal): Promise<{ durum: 'tamam'; kayitlar: readonly SeriSatiri[] } | Hata> {
  if (kiraciId === null) return YETKISIZ
  try {
    // Ucuz erken ret (pahalı eylem): tek başlık sorgusuyla kiracının seri sayısı alınır; seçili (tekil) kimlik sayısı bunu aşıyorsa kimliklerin bir kısmı bu kiracıda YOKTUR
    // (uydurma, silinmiş ya da başka kiracının) ve 100'lük parça taramasına girilmez. Sayı okunamazsa ön kontrol atlanır, tarama kendi hata yollarıyla sürer.
    const sayim = await sinyalle(supabase.from('katalog_aile').select('id', { count: 'exact', head: true }).eq('tenant_id', kiraciId), sinyal)
    if (sayim.error) return hataDurumu(sayim.error)
    if (typeof sayim.count === 'number' && new Set(kimlikler).size > sayim.count) return OLCULEMEDI
    const sonuc: SeriSatiri[] = []
    for (let bas = 0; bas < kimlikler.length; bas += SECILI_PARCA) {
      const parca = kimlikler.slice(bas, bas + SECILI_PARCA)
      const { data, error } = await sinyalle(supabase.from('katalog_aile').select(SERI_SECIM).eq('tenant_id', kiraciId).in('id', [...parca]).order('id', { ascending: true }), sinyal)
      if (error) return hataDurumu(error)
      if (!Array.isArray(data)) return OLCULEMEDI
      const satirlar: HamSatir[] = []
      for (const h of data as unknown[]) {
        const s = satirCoz(h)
        if (s === null) return OLCULEMEDI
        satirlar.push(s)
      }
      if (satirlar.length === 0) continue
      const zengin = await satirlariZenginlestir(supabase, kiraciId, satirlar, sinyal)
      if (zengin.durum !== 'tamam') return zengin
      sonuc.push(...zengin.satirlar)
    }
    return { durum: 'tamam', kayitlar: sonuc }
  } catch {
    return OLCULEMEDI
  }
}
