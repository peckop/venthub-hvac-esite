import { varsayilanEslesme } from '@/lib/panel/liste/motor'
import { panelTarih } from '@/lib/panel/tarih'

import { LISTE_DURUMLARI, type UiDurum } from './durum'
import { HIZLI_KIMLIKLERI, type HizliKimlik, hizliUyar, siteKaynagiMi, tarihUyar } from './gorunum'
import type { TeklifKaydi } from './okuma'

/**
 * Teklif listesi dışa aktarımının süzgeci (STS-141): dosya EKRANDA süzülen kümeyi taşır. İstemci süzgeci sunucu eylemine HAM değer olarak gönderir; burada, sunucuda,
 * KAPALI kümelere karşı doğrulanır (`suzgecCoz`). Tanınmayan anahtar, tür ya da değer süzgeçsiz (tüm liste) sayılmaz: `null` döner, çağıran isteği REDDEDER.
 *  - hızlı görünüm: `HIZLI_KIMLIKLERI`; tarih: `''`, `'7'`, `'30'`; kaynak: yalnız `site` işareti (boolean); durum: `LISTE_DURUMLARI`.
 *  - `q` (arama metni) müşteri adı olabilir: SERBEST metindir, yalnız sunucuda eşleşme için kullanılır; adrese, denetim izine ve günlüğe ASLA yazılmaz
 *    (`suzgecIzi` onu taşımaz, yalnız "arama kullanıldı" işareti verir).
 * Koşullar ekranınkilerle AYNI işlevlerdir (`hizliUyar`, `tarihUyar`, `siteKaynagiMi`, `varsayilanEslesme`): ikinci bir süzgeç tanımı yoktur.
 */
export type TarihAraligi = '' | '7' | '30'

export interface TeklifSuzgeci {
  readonly hizli: HizliKimlik
  readonly tarih: TarihAraligi
  readonly site: boolean
  readonly durum: UiDurum | ''
  readonly q: string
}

export const BOS_SUZGEC: TeklifSuzgeci = { hizli: '', tarih: '', site: false, durum: '', q: '' }

/** Arama metni üst sınırı (kod noktası değil UTF-16 birimi); aşan istek reddedilir. */
export const ARAMA_SINIRI = 200

const ANAHTARLAR: readonly string[] = ['hizli', 'tarih', 'site', 'durum', 'q']

/** DÜZ nesne: prototipi `Object.prototype` ya da `null`. Map, Set, Date, sınıf örnekleri ve dizi düz değildir (boş süzgeç sayılmaz, reddedilir). */
const nesneMi = (x: unknown): x is Record<string, unknown> => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false
  const p: unknown = Object.getPrototypeOf(x)
  return p === Object.prototype || p === null
}
const al = (n: Record<string, unknown>, k: string): unknown => (Object.hasOwn(n, k) ? n[k] : undefined)

/** İstemciden gelen HAM süzgeç → doğrulanmış süzgeç; geçersizse `null`. `undefined`/`null` = süzgeç yok. */
export function suzgecCoz(ham: unknown): TeklifSuzgeci | null {
  if (ham === undefined || ham === null) return BOS_SUZGEC
  if (!nesneMi(ham)) return null
  if (Object.keys(ham).some((k) => !ANAHTARLAR.includes(k))) return null
  const h = al(ham, 'hizli')
  const t = al(ham, 'tarih')
  const s = al(ham, 'site')
  const d = al(ham, 'durum')
  const q = al(ham, 'q')
  const hizli = h === undefined ? '' : HIZLI_KIMLIKLERI.find((k) => k === h)
  const tarih: TarihAraligi | undefined = t === undefined || t === '' ? '' : t === '7' || t === '30' ? t : undefined
  const durum = d === undefined || d === '' ? '' : LISTE_DURUMLARI.find((k) => k === d)
  if (hizli === undefined || tarih === undefined || durum === undefined) return null
  if (s !== undefined && typeof s !== 'boolean') return null
  if (q !== undefined && (typeof q !== 'string' || q.length > ARAMA_SINIRI)) return null
  return { hizli, tarih, site: s === true, durum, q: typeof q === 'string' ? q.trim() : '' }
}

/** Aranabilir metin (ekrandaki arama kutusuyla AYNI): numara, müşteri, durum adı, kalem adları, tutar (ayraçsız tam sayı da), tarih (prototip ALAN, 38). */
export function aramaMetni(t: TeklifKaydi, durumAdi: (d: UiDurum) => string): string {
  return [t.no, t.musteri, durumAdi(t.durum), ...t.kalemler.map((k) => k.ad), t.genel === null ? null : String(Math.round(t.genel)), panelTarih(t.olusturma)]
    .filter((p): p is string => p !== null && p !== '')
    .join(' ')
}

/** Doğrulanmış süzgeci listeye uygular: kaynak, tarih, hızlı görünüm, durum, arama (hepsi birlikte). Sıra korunur. */
export function suzgecUygula(teklifler: readonly TeklifKaydi[], s: TeklifSuzgeci, bugun: string, durumAdi: (d: UiDurum) => string): TeklifKaydi[] {
  return teklifler.filter(
    (t) =>
      (!s.site || siteKaynagiMi(t.kaynak)) &&
      tarihUyar(t, s.tarih, bugun) &&
      hizliUyar(s.hizli, t, bugun) &&
      (s.durum === '' || t.durum === s.durum) &&
      (s.q === '' || varsayilanEslesme(aramaMetni(t, durumAdi), s.q)),
  )
}

// `type` (interface değil): Supabase `Json` alanına yazılabilmesi için örtük dizin imzası gerekir (interface'te yok, tsc TS2322).
export type SuzgecIzi = {
  readonly hizli?: HizliKimlik
  readonly tarih?: '7' | '30'
  readonly kaynak?: 'site'
  readonly durum?: UiDurum
  /** Arama metni KENDİSİ yazılmaz (müşteri adı olabilir); yalnız kullanıldığı işaretlenir. */
  readonly arama?: true
}

/** Denetim izine yazılacak süzgeç özeti: yalnız KAPALI kümeden gelen kodlar ve "arama var" işareti. Süzgeç yoksa `null` (iz satırında anahtar da yoktur). */
export function suzgecIzi(s: TeklifSuzgeci): SuzgecIzi | null {
  const iz: SuzgecIzi = {
    ...(s.hizli === '' ? {} : { hizli: s.hizli }),
    ...(s.tarih === '' ? {} : { tarih: s.tarih }),
    ...(s.site ? { kaynak: 'site' as const } : {}),
    ...(s.durum === '' ? {} : { durum: s.durum }),
    ...(s.q === '' ? {} : { arama: true as const }),
  }
  return Object.keys(iz).length === 0 ? null : iz
}
