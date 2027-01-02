import { AsyncLocalStorage } from 'node:async_hooks'
import { okumaAsamasinda, type ParcaOlcumu } from '@/lib/services/katalog/okuma-olcumu'

/**
 * Hesapla fan veri setinin SOĞUK yol ölçümü (URN-436). Önbellek kaçırılınca `fanVeriSetiOku` aşama aşama kurulur (seriler, kategoriler, markalar,
 * kullanımlar, modeller, kademe, hesap); sürelerin hangi aşamada harcandığı yayında görünmeden soğuk 5,8 sn'nin sebebi ölçülemez. Ölçüm YALNIZ
 * soğuk yolda çalışır: sıcak yolda `unstable_cache` geri çağrısı hiç koşmaz ve `asamaOlc` ölçer verilmezse `performance.now` bile çağırmaz.
 *
 * Süreler önbelleğe YAZILMAZ (girdi JSON'dur, ölçüm veri değildir): geri çağrı içinde toplanır, istek bağlamı varsa `AsyncLocalStorage` ile route'a
 * taşınır (`Server-Timing`), her koşuda ayrıca tek satır günlüğe de düşer. Sır ve kişisel veri taşımaz: yalnız aşama adı, süre ve bayt sayısı.
 */

export interface AsamaSuresi {
  ad: string
  ms: number
  /** Başlıkta `desc="..."` olur (yalnız harf, rakam, boşluk, `=`, `_`, `.`, `-`); süre dışı sayaçlar (satır, bayt) için. */
  not?: string
}

export type AsamaOlcer = (ad: string, ms: number) => void

/** İsteğin kaynağı (URN-436): `isitma` = açılış ısıtması (başlıklı iç istek), `ziyaretci` = diğer her istek (başlık dışarıdan da gönderilebilir: yalnız günlük etiketi, karar vermez), `yenileme` = süreç içi son-iyi-değer katmanının arka plan yenilemesi (`fan-veri-bellegi.ts`; istek kapsamı yok). */
export type IstekKaynagi = 'isitma' | 'ziyaretci' | 'yenileme'

interface SogukKapsam {
  liste: AsamaSuresi[]
  kaynak: IstekKaynagi
}

const kapsam = new AsyncLocalStorage<SogukKapsam>()

/** `is`i süreyle çalıştırır; `olcer` yoksa (sıcak yol, ölçüm istenmedi) hiçbir şey eklemez. Hata düşse de süre bildirilir, hata yutulmaz. İçindeki önbellek parçaları bu aşamaya yazılır (`okumaAsamasinda`). */
export async function asamaOlc<T>(olcer: AsamaOlcer | undefined, ad: string, is: () => Promise<T>): Promise<T> {
  if (olcer === undefined) return is()
  const bas = performance.now()
  try {
    return await okumaAsamasinda(ad, is)
  } finally {
    olcer(ad, performance.now() - bas)
  }
}

/** Route: `is` içinde (önbellek kaçırılırsa) bildirilen soğuk aşamaları isteğe özel toplar. Önbellek isabetinde liste boştur. */
export async function sogukAsamalariTopla<T>(is: () => Promise<T>, kaynak: IstekKaynagi = 'ziyaretci'): Promise<{ sonuc: T; asamalar: readonly AsamaSuresi[] }> {
  const liste: AsamaSuresi[] = []
  const sonuc = await kapsam.run({ liste, kaynak }, is)
  return { sonuc, asamalar: liste }
}

/** Soğuk okumanın sonunda çağrılır; istek kapsamı yoksa (arka plan yenilemesi, başka çağıran) sessizce atılır. */
export function sogukAsamaBildir(asamalar: readonly AsamaSuresi[]): void {
  kapsam.getStore()?.liste.push(...asamalar)
}

/** Soğuk koşuyu başlatan isteğin kaynağı; istek kapsamı yoksa (arka plan yenilemesi) `bilinmiyor`. */
export function sogukIstekKaynagi(): IstekKaynagi | 'bilinmiyor' {
  return kapsam.getStore()?.kaynak ?? 'bilinmiyor'
}

/** Başlık değerinden istek kaynağı: yalnız `1` ısıtmadır. */
export function istekKaynagiCoz(baslik: string | null): IstekKaynagi {
  return baslik === '1' ? 'isitma' : 'ziyaretci'
}

/** `Server-Timing` başlık değeri: `<ad>;dur=<ms>`. Jetona uymayan karakter tire olur; sonlu olmayan süre atılır. */
export function serverTiming(asamalar: readonly AsamaSuresi[]): string {
  return asamalar
    .filter((a) => Number.isFinite(a.ms) && a.ms >= 0)
    .map((a) => `${a.ad.replace(/[^A-Za-z0-9_-]/g, '-')};dur=${a.ms.toFixed(1)}${a.not === undefined ? '' : `;desc="${a.not.replace(/[^A-Za-z0-9 =_.-]/g, '-')}"`}`)
    .join(', ')
}

/** Başlığa eklenen süre dökümü kalemlerinin üst sınırı (aşama kalemlerine EK): başlık kısa kalsın. */
export const EK_KALEM_EN_COK = 12

/** Ek kalemleri sınıra indirir (baştan tutar: sıra önem sırasıdır). */
export function kalemSinirla(kalemler: readonly AsamaSuresi[], en: number = EK_KALEM_EN_COK): AsamaSuresi[] {
  return kalemler.slice(0, Math.max(0, en))
}

/** Bir aşamanın önbellek parçalarından çıkan sayılar. Süreler PARÇA süreleri TOPLAMIDIR (parçalar koşut koşar: duvar saati değildir). */
export interface AsamaDokumu {
  parca: number
  /** Önbellek isabeti olan (geri çağrısı koşmayan) parça sayısı. */
  isabet: number
  /** PostgREST istekleri (`await sorgu`: ağ + yanıt çözümü). */
  istekMs: number
  /** Geri çağrının kalanı: satırları haritaya çevirme (süre - istek - yeniden deneme beklemesi, parça başına en az 0). */
  jsonMs: number
  /** `katalogOnbellegi` toplamı - geri çağrı: girdi arama, yazım, JSON (parça başına en az 0). */
  onbellekMs: number
  /** En uzun parçanın toplam süresi (koşut parçalarda aşamanın alt sınırı). */
  enUzunMs: number
  /** Aşama süresi - en uzun parça (en az 0): parçalar dışındaki ya da koşutluğun yemediği bekleme/CPU sırası. */
  beklemeMs: number
  satir: number
  /** Tahmini bayt: satırların `JSON.stringify` uzunluğu (ham ağ gövdesi değil). */
  tahminiBayt: number
  istekSayisi: number
  yenidenDeneme: number
  /** Yeniden deneme beklemesi (ms) toplamı. */
  yenidenBeklemeMs: number
  /** Yeniden denemeye yol açan hata kodları, kod başına sayı ("57014:4,25P02:2"); yeniden deneme yoksa boş. */
  yenidenKodlar: string
}

/** Hata kodu listesini "kod:sayı" özetine çevirir (kod adına göre sıralı, deterministik). */
export function kodOzeti(kodlar: readonly string[]): string {
  const sayac = new Map<string, number>()
  for (const k of kodlar) sayac.set(k, (sayac.get(k) ?? 0) + 1)
  return [...sayac].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}:${n}`).join(',')
}

const enAz0 = (n: number): number => (n > 0 ? n : 0)

export function asamaDokumu(asamaMs: number, parcalar: readonly ParcaOlcumu[]): AsamaDokumu {
  const enUzunMs = parcalar.reduce((en, p) => Math.max(en, p.toplamMs), 0)
  return {
    parca: parcalar.length,
    isabet: parcalar.filter((p) => p.isabet).length,
    istekMs: parcalar.reduce((t, p) => t + p.istekMs, 0),
    jsonMs: parcalar.reduce((t, p) => t + enAz0(p.okuMs - p.istekMs - p.bekleMs), 0),
    onbellekMs: parcalar.reduce((t, p) => t + enAz0(p.toplamMs - p.okuMs), 0),
    enUzunMs,
    beklemeMs: enAz0(asamaMs - enUzunMs),
    satir: parcalar.reduce((t, p) => t + p.satir, 0),
    tahminiBayt: parcalar.reduce((t, p) => t + p.bayt, 0),
    istekSayisi: parcalar.reduce((t, p) => t + p.istekSayisi, 0),
    yenidenDeneme: parcalar.reduce((t, p) => t + p.yenidenDeneme, 0),
    yenidenBeklemeMs: parcalar.reduce((t, p) => t + p.bekleMs, 0),
    yenidenKodlar: kodOzeti(parcalar.flatMap((p) => p.yenidenKodlar)),
  }
}

/** Başlık kalemleri (5): `<önek>-istek` (desc: parça, satır, tahmini bayt, yeniden deneme), `-json`, `-onb`, `-uzun`, `-bekle`. Önek kısa: `m` modeller, `k` kademe. */
export function dokumKalemleri(onek: string, d: AsamaDokumu): AsamaSuresi[] {
  return [
    { ad: `${onek}-istek`, ms: d.istekMs, not: `p=${d.parca} s=${d.satir} B=${d.tahminiBayt} d=${d.yenidenDeneme}` },
    { ad: `${onek}-json`, ms: d.jsonMs },
    { ad: `${onek}-onb`, ms: d.onbellekMs },
    { ad: `${onek}-uzun`, ms: d.enUzunMs },
    { ad: `${onek}-bekle`, ms: d.beklemeMs },
  ]
}

/** Günlük için parça özeti (kişisel veri yok: ad, ms, satır, tahmini bayt). */
export function parcaGunlugu(p: ParcaOlcumu): Record<string, string | number | boolean> {
  return {
    ad: p.ad,
    asama: p.asama,
    ms: Math.round(p.toplamMs),
    istekMs: Math.round(p.istekMs),
    jsonMs: Math.round(enAz0(p.okuMs - p.istekMs - p.bekleMs)),
    onbellekMs: Math.round(enAz0(p.toplamMs - p.okuMs)),
    satir: p.satir,
    tahminiBayt: p.bayt,
    istek: p.istekSayisi,
    yenidenDeneme: p.yenidenDeneme,
    yenidenKodlar: kodOzeti(p.yenidenKodlar),
    isabet: p.isabet,
  }
}

/** Günlük için dökümü yuvarlar (ms tamsayı). */
export function dokumGunlugu(d: AsamaDokumu): Record<string, number | string> {
  return {
    parca: d.parca,
    isabet: d.isabet,
    istekMs: Math.round(d.istekMs),
    jsonMs: Math.round(d.jsonMs),
    onbellekMs: Math.round(d.onbellekMs),
    enUzunMs: Math.round(d.enUzunMs),
    beklemeMs: Math.round(d.beklemeMs),
    satir: d.satir,
    tahminiBayt: d.tahminiBayt,
    istekSayisi: d.istekSayisi,
    yenidenDeneme: d.yenidenDeneme,
    yenidenBeklemeMs: Math.round(d.yenidenBeklemeMs),
    yenidenKodlar: d.yenidenKodlar,
  }
}

/** Soğuk aşamalar başlıkta `soguk-` önekiyle görünür (önbellek isabetinde hiç yoktur); önek burada, ad kuralı tek yerde. */
export function sogukBaslikAdi(asama: AsamaSuresi): AsamaSuresi {
  return { ...asama, ad: `soguk-${asama.ad}` }
}

/** Next veri önbelleği girdi sınırı 2 MB (`incremental-cache/index.js`: aşan girdi YAZILMAZ, her istek soğuk kalır); uyarı eşiği 1,5 MB. */
export const BOYUT_UYARI_BAYT = 1.5 * 1024 * 1024
export const BOYUT_SINIRI_BAYT = 2 * 1024 * 1024

export type BoyutDurumu = 'tamam' | 'uyari' | 'sinir-asildi'

export function boyutDurumu(bayt: number): BoyutDurumu {
  if (bayt > BOYUT_SINIRI_BAYT) return 'sinir-asildi'
  return bayt >= BOYUT_UYARI_BAYT ? 'uyari' : 'tamam'
}
