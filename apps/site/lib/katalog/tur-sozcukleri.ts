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
