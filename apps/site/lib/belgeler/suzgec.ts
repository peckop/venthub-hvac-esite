/**
 * İndirme Merkezi'nin saf kuralları (TSR-156; şartname BL-10, BL-11, BL-13, BL-31, BL-39, BL-40): türler, kart biçimi, süzgeç. Rota ve veri
 * okuma yok, bu yüzden istemci bileşeni de içe alabilir (rota tablosu istemci paketine girmez). Okuma ve adres üretimi `veri.ts`'tedir.
 */

/**
 * Belge türleri, ekrandaki sıra sabit (BL-10). `ad`: sözlük anahtarı (bu dosya istemci paketine girer, sözlük içe alınamaz; anahtarların
 * sözlükte olduğunu `belgeler.tsx` derleme zamanında ve `sayfa.test.tsx` çalışma zamanında doğrular). `simge`: `belge-simge.ts` anahtarı.
 */
export const BELGE_TURLERI = [
  { id: 'katalog', ad: 'js.Kataloglar', simge: 'seri' },
  { id: 'foy', ad: 'js.Teknik föyler', simge: 'model' },
  { id: 'cad', ad: 'js.CAD çizimleri', simge: 'proje' },
  { id: 'kilavuz', ad: 'js.Kurulum kılavuzları', simge: 'yardim' },
  { id: 'uygunluk', ad: 'js.Uygunluk beyanları', simge: 'onay' },
] as const

export type BelgeTuru = (typeof BELGE_TURLERI)[number]['id']

/** Ekrandaki bir belge kartı: yayınlanmış satır + adresler (sunucuda üretilir, istemciye düz veri gider). */
export interface BelgeKarti {
  kimlik: string
  tur: BelgeTuru
  ad: string
  marka: string
  /** PDF adresi; kök tanımsızsa ya da satırın PDF'i yoksa `null` (kart "Belge iste" olur). */
  pdf: string | null
  /** PDF boyu, MB. */
  boy: number | null
  /** Kapak görseli adresi; kök tanımsızsa `null` (kapak zemini boş çizilir). */
  kapak: string | null
  /** "Belge iste" hedefi (destek sayfası, `?konu=belge`); rota tablosunda yoksa `null`. */
  istek: string | null
}

/** İstenen belgesiz türleri adrese ekler: `…?konu=belge` → `…?konu=belge&belge=foy,cad` (BL-33). Tür yoksa adres aynen döner. */
export function istegeBelgeEkle(istek: string | null, belgeTurleri: readonly string[]): string | null {
  if (istek === null || belgeTurleri.length === 0) return istek
  return `${istek}&belge=${belgeTurleri.map(encodeURIComponent).join(',')}`
}

/** Arama için: Türkçe küçük harf, aksan sökme, `ı → i` (BL-39). */
export function normalle(metin: string): string {
  return metin
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
}

export interface BelgeSuzgeci {
  tur: readonly string[]
  marka: readonly string[]
  q: string
}

export interface SuzgecSonucu {
  liste: BelgeKarti[]
  /** Tür sayıları: arama + marka süzgecine göre (BL-11). */
  turSayisi: Readonly<Record<string, number>>
  /** Marka sayıları: arama + tür süzgecine göre; liste kısalmaz, sayı 0 olur (BL-13). */
  markaSayisi: Readonly<Record<string, number>>
  /** Seçilen türlerin TÜMÜNÜN hiç belgesi yok (BL-31). */
  turBos: boolean
}

/** Markalar, Türkçe yerel sıralı. */
export function belgeMarkalari(kartlar: readonly BelgeKarti[]): string[] {
  return [...new Set(kartlar.map((b) => b.marka).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'))
}

/** Tür ve marka kendi içinde VEYA, ikisi arasında VE; arama VE ve her sözcük `ad + marka` içinde geçmeli (BL-39, BL-40). */
export function belgeleriSuz(kartlar: readonly BelgeKarti[], suzgec: BelgeSuzgeci): SuzgecSonucu {
  const sozcukler = normalle(suzgec.q).split(/\s+/).filter(Boolean)
  const qOk = (b: BelgeKarti) => {
    const h = normalle(`${b.ad} ${b.marka}`)
    return sozcukler.every((w) => h.includes(w))
  }
  const mOk = (b: BelgeKarti) => suzgec.marka.length === 0 || suzgec.marka.includes(b.marka)
  const tOk = (b: BelgeKarti) => suzgec.tur.length === 0 || suzgec.tur.includes(b.tur)
  const bm = kartlar.filter((b) => qOk(b) && mOk(b))
  const bt = kartlar.filter((b) => qOk(b) && tOk(b))
  const liste = bm.filter(tOk)
  const turSayisi: Record<string, number> = {}
  for (const t of BELGE_TURLERI) turSayisi[t.id] = bm.filter((b) => b.tur === t.id).length
  const markaSayisi: Record<string, number> = {}
  for (const m of belgeMarkalari(kartlar)) markaSayisi[m] = bt.filter((b) => b.marka === m).length
  const turBos = liste.length === 0 && suzgec.tur.length > 0 && suzgec.tur.every((k) => !kartlar.some((b) => b.tur === k))
  return { liste, turSayisi, markaSayisi, turBos }
}

/** `{n}`, `{ad}` gibi yer tutucuları doldurur. */
export function doldur(sablon: string, degerler: Readonly<Record<string, string | number>>): string {
  return sablon.replace(/\{(\w+)\}/g, (tam, anahtar: string) => (anahtar in degerler ? String(degerler[anahtar]) : tam))
}
