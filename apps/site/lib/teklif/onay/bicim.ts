/**
 * Teklif onay ekranının SAF biçim yardımcıları (STS-52, TSR-200): tarih, süre, para. İstemci bileşeni de içe alır,
 * bu yüzden zod, sözlük ve sunucu modülü İÇERMEZ (kural 4). Model ve zod'lu yardımcılar `gorunum.ts`'tedir (burayı yeniden dışa açar).
 * Kalem tablosu belgenin içindedir (TO3-9); adet ve iskonto yazımı belge bileşenindedir.
 */

export type TeklifParaBirimi = 'TRY' | 'USD' | 'EUR'

/** Süre uyarı eşiği (gün): bu değer ve altı uyarı bandı çıkarır (TO-10, mantık dosyası `gun <= 3`). */
export const UYARI_ESIGI_GUN = 3

const ISO_GUN = /^(\d{4})-(\d{2})-(\d{2})/

/** `YYYY-MM-DD` (ya da tam ISO) başının gün sayısı (UTC gece yarısı, ms); geçersizse null. */
function gunDamgasi(iso: string | null): number | null {
  if (iso === null) return null
  const m = ISO_GUN.exec(iso)
  if (m === null) return null
  const [, y, a, g] = m
  const t = Date.UTC(Number(y), Number(a) - 1, Number(g))
  return Number.isNaN(t) ? null : t
}

/** Bugünün Türkiye günü (`YYYY-MM-DD`). Sayfa çağırır; görünüm bugünü prop olarak alır, saat okumaz. */
export function bugunIso(simdi: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(simdi)
}

/**
 * Geçerlilik gününe kalan gün: bugün 0, yarın 1, dün -1. Geçerlilik ya da bugün çözülemezse null (süre bilgisi yok).
 * Mantık dosyasıyla aynı: `Math.round((geçerlilik - bugün) / 864e5)`.
 */
export function kalanGun(gecerlilik: string | null, bugun: string): number | null {
  const son = gunDamgasi(gecerlilik)
  const simdi = gunDamgasi(bugun)
  if (son === null || simdi === null) return null
  return Math.round((son - simdi) / 86_400_000)
}

const PARA_SIMGESI: Readonly<Record<TeklifParaBirimi, string>> = { TRY: '₺', USD: '$', EUR: '€' }

/**
 * Para yazımı prototipin tek kaynağıyla aynıdır (`_kart/katalog.js` `para`, sitede `ds/data/bicim.ts` `formatPrice`): simge BAŞTA ve boşluksuz
 * ("₺14.976,58"; USD "$", EUR "€"), iki ondalık, binlik ayraçlı; TR'de tr-TR, EN'de en-GB ("₺14,976.58"). (OPS kararı 27 Aralık: prototipte
 * karşılığı olan biçimde "site biçimi" diye fark bırakılmaz.)
 */
export function paraYaz(tutar: number, para: TeklifParaBirimi, dil: 'tr' | 'en' = 'tr'): string {
  // Sayı olmayan tutar "0,00" diye yazılmaz (sahte sıfır müşteriyi yanıltır); çizgi yazılır, "NaN" ekrana çıkmaz.
  if (typeof tutar !== 'number' || !Number.isFinite(tutar)) return '–'
  const sayi = tutar.toLocaleString(dil === 'en' ? 'en-GB' : 'tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${PARA_SIMGESI[para]}${sayi}`
}

/** `2026-12-22` → `22.12.2026`; boş ya da çözülemeyen değer için boş dize. */
export function tarihYaz(iso: string | null): string {
  if (iso === null) return ''
  const m = ISO_GUN.exec(iso)
  return m === null ? '' : `${m[3]}.${m[2]}.${m[1]}`
}
