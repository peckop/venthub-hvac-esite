import type { Dil } from '@/lib/dil'

/**
 * Seri adı ürünün türünü söylüyor mu (URN-245, Recep kararı 20 Ara). Söylemiyorsa kartın seri satırına kategori adı eklenir
 * ("Vortice Punto · Banyo Fanları"). Kural sözcük tabanlıdır, dile göre; seri kodu listesi yoktur.
 */
const TUR_SOZCUKLERI: Record<Dil, RegExp> = {
  tr: /fan|aspiratör|vantilatör|perde|cihaz|ısıtıcı|soğutucu|anahtar|sürücü|ünite|batarya|s[ae]p[ae]ratör|klape|filtre|susturucu|panjur|menfez|kumanda|regülatör|sensör|geri kazanım|nem alma/,
  en: /fan|curtain|unit|heater|cooler|switch|drive|controller|coil|separator|damper|filter|silencer|louvre|grille|regulator|sensor|recovery|dehumidifier|ventilator|exchanger/,
}

export function turYaziyor(ad: string, dil: Dil): boolean {
  return TUR_SOZCUKLERI[dil].test(ad.toLocaleLowerCase(dil === 'en' ? 'en-US' : 'tr-TR'))
}

/**
 * Kısa tekil tür adı sözlük anahtarı, kategori düğümünün KANONİK koduna göre (URN-403, Recep kararı 25 Ara). Ad metninden
 * türetilmez; çoğul → tekil çekimi yoktur. Yalnız adı doğrulanan türler yazılır; listede olmayan kategori kartta tür
 * eklemez (seri adı olduğu gibi kalır). Eksik türlerin listesi iş raporundadır.
 */
export const TUR_TEKIL_ANAHTARLARI = {
  'bathroom-toilet-fans': 'tur.tekil.bathroom-toilet-fans',
  'axial-industrial-fans': 'tur.tekil.axial-industrial-fans',
  'centrifugal-fans': 'tur.tekil.centrifugal-fans',
  // Isı geri kazanım türlerinde prototipin kısa adı zaten sözlükte var (kat.igk.kisa: "Isı Geri Kazanım" / "Heat Recovery"); yinelenmez.
  'ducted-central-hrv': 'kat.igk.kisa',
  'single-room-hrv': 'kat.igk.kisa',
} as const

/** Marka adı baştan arka arkaya tekrarlanıyorsa ("Vortice Vortice X") tek bırakılır; marka hiç yoksa ad dokunulmaz (ön ek eklenmez). */
function markaTekrariniAt(ad: string, markaAdi: string | undefined): string {
  const marka = markaAdi?.trim() ?? ''
  if (marka === '') return ad
  // Karşılaştırma dilden bağımsız katlanır: tr-TR'de "VORTICE" küçülünce "vortıce" olur ve "Vortice" ile eşleşmezdi (İ, ı, I hepsi i).
  const kat = (s: string): string => s.replace(/[İı]/g, 'i').toLocaleLowerCase('en-US')
  const kucuk = kat(marka)
  let kalan = ad.trim()
  const tekrar = `${kucuk} ${kucuk}`
  // Sözcük sınırı şart: "Vortice Vorticel" markanın iki kez yazılması değildir.
  const tekrarVar = (): boolean => {
    const k = kat(kalan)
    return k.startsWith(tekrar) && (k.length === tekrar.length || /\s/.test(k.charAt(tekrar.length)))
  }
  while (tekrarVar()) kalan = kalan.slice(marka.length + 1).trimStart()
  return kalan
}

/**
 * Kartın seri satırı (URN-403): "<seri adı> · <kısa tekil tür>". Seri adı serinin uzun adıdır, katalogda nasılsa (marka dâhil);
 * yalnız ardışık marka tekrarı tek bırakılır. Ad türü zaten söylüyorsa ya da tür adı yoksa yalnız seri adı yazılır; ad yoksa null.
 * Ana sayfa şeritleri ve mahal şeridi kartı `urunKarti` ile kurar; bu işlev tek yazıcıdır.
 */
export function seriSatiri(uzunAd: string | null, turAdi: string | undefined, markaAdi: string | undefined, dil: Dil): string | null {
  if (uzunAd === null) return null
  const ad = markaTekrariniAt(uzunAd, markaAdi)
  const tur = turAdi?.trim() ?? ''
  return tur === '' || turYaziyor(ad, dil) ? ad : `${ad} · ${tur}`
}
