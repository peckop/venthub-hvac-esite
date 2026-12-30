import { karsilastirici } from './motor'
import { sayiCoz, sutunToplami, type ListeDili } from './sayi'
import { OLCU_KAYIT_SAYISI, type MotorSutunu, type OzetDurumu } from './tipler'

/**
 * Gruplama (LK-7, LM-3, LM-4) ve özet tablo (LK-8, LM-5, LB-8). Saf. YALNIZ istemci kipinde kullanılır
 * (şartname D-2: sunucu kipinde bütün kayıtlar bellekte olmadığı için gruplama ve özet yoktur).
 * Boş değer `''` ile temsil edilir; ekranda "Boş" etiketiyle çizilir ve en sona konur.
 */

const ADAY_EN_AZ_DEGER = 2
const ADAY_EN_COK_DEGER = 25
/** Adaylar ilk bu kadar kayıttan türetilir (LB-11: `kur` yolu 2000; istemci kipi zaten ≤2000 kayıt içindir). */
export const ADAY_KAYIT_SINIRI = 2000

/**
 * LM-3 aday sütunlar: satır sayısı ≥2; işlem ve sağa yaslı (sayı) sütunlar hariç; ilk sütun aday değil; 2-25 farklı ve tekrar eden değer.
 * `zorunlu` (süzgeç sütunları) her zaman aday (işlem ve ilk-sütun kuralından yalnız o hâlde muaf değildir: işlem sütunu hiçbir zaman aday olmaz).
 */
export function grupAdaylari<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], zorunlu: readonly string[] = []): string[] {
  if (kayitlar.length < 2) return []
  const ornek = kayitlar.slice(0, ADAY_KAYIT_SINIRI)
  return sutunlar
    .filter((s, i) => {
      if (s.eylem === true) return false
      if (zorunlu.includes(s.id)) return true
      if (i === 0 || s.hiza === 'sag') return false
      const dolu = ornek.map((k) => s.metin(k)).filter((m) => m !== '')
      const farkli = new Set(dolu).size
      return farkli >= ADAY_EN_AZ_DEGER && farkli <= ADAY_EN_COK_DEGER && farkli < dolu.length
    })
    .map((s) => s.id)
}

export interface Grup<T> {
  /** Sütun değeri; boş değer `''`. */
  deger: string
  /** Grubun kodu (gruplanan sütunun süzgeç `degerler` kodu): tablo grup başlığı noktası bu koda göre boyanır (data-durum). Kod bilinmiyorsa yok. */
  kimlik?: string
  kayitlar: T[]
  /** Sağa yaslı sütun kimliği → biçimli toplam (yalnız birim ortaksa). */
  toplamlar: Record<string, string>
}

/** Değere göre (Türkçe, sayısal doğal sıra) gruplar; boş değer en sonda. */
export function grupla<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], sutunId: string, dil: ListeDili): Grup<T>[] {
  const sutun = sutunlar.find((s) => s.id === sutunId)
  if (sutun === undefined) return []
  const harita = new Map<string, T[]>()
  for (const k of kayitlar) {
    const d = sutun.metin(k)
    const l = harita.get(d)
    if (l === undefined) harita.set(d, [k])
    else l.push(k)
  }
  const kars = karsilastirici(dil)
  const sayiSutunlari = sutunlar.filter((s) => s.hiza === 'sag' && s.eylem !== true)
  return [...harita.entries()]
    .sort(([a], [b]) => (a === '' ? (b === '' ? 0 : 1) : b === '' ? -1 : kars(a, b)))
    .map(([deger, liste]) => {
      const toplamlar: Record<string, string> = {}
      for (const s of sayiSutunlari) {
        const t = sutunToplami(liste.map((k) => s.metin(k)), dil)
        if (t !== null) toplamlar[s.id] = t.yazi
      }
      return { deger, kayitlar: liste, toplamlar }
    })
}

/** LM-5: toplanabilir sayı sütunları (sağa yaslı, en az bir hücresi sayı). */
export function ozetOlculeri<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], dil: ListeDili): string[] {
  return sutunlar
    .filter((s) => s.hiza === 'sag' && s.eylem !== true && kayitlar.some((k) => sayiCoz(s.metin(k), dil) !== null))
    .map((s) => s.id)
}

/** Özet tabloda en çok bu kadar sütun değeri gösterilir; kalanı "Diğer" (LK-8). */
export const OZET_SUTUN_SINIRI = 12

export interface OzetSonucu {
  /** Satır değerleri (boş değer `''`, sonda). */
  satirlar: string[]
  /** Sütun değerleri (boş `''`, sonda); sütun sütunu yoksa boş dizi. */
  sutunlar: string[]
  /** Sütun değerlerinin kalanı "Diğer"e toplandı mı (son sütun "Diğer"dir ve `''` ile karışmaz: `digerVar` ile ayrılır). */
  digerVar: boolean
  /** [satır][sütun]; karşılığı olmayan hücre null. Sütun sütunu yoksa tek sütun (ölçü). */
  hucre: Array<Array<number | null>>
  satirToplam: number[]
  sutunToplam: number[]
  genel: number
  birim: string
  birimOnde: boolean
}

/**
 * Pivot: satır × sütun değeri → ölçü toplamı. Ölçü kayıt sayısıdır (`__n`) ya da bir sayı sütunudur (sayı ayrıştırılamazsa o hücre 0).
 * 12'den çok sütun değeri varsa en yüksek toplamlı 12'si kalır (doğal sırada), kalanı "Diğer"e toplanır.
 */
export function ozetle<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], durum: OzetDurumu, dil: ListeDili): OzetSonucu | null {
  const satirSutunu = sutunlar.find((s) => s.id === durum.satir)
  if (durum.satir === null || satirSutunu === undefined) return null
  const sutunSutunu = durum.sutun !== null && durum.sutun !== durum.satir ? sutunlar.find((s) => s.id === durum.sutun) : undefined
  const olcuSutunu = durum.olcu === OLCU_KAYIT_SAYISI ? undefined : sutunlar.find((s) => s.id === durum.olcu)
  const kars = karsilastirici(dil)

  let birim = ''
  let birimOnde = false
  if (olcuSutunu !== undefined) {
    const ilk = kayitlar.map((k) => sayiCoz(olcuSutunu.metin(k), dil)).find((s) => s !== null)
    if (ilk !== undefined && ilk !== null) {
      const hepsiAyni = kayitlar.every((k) => {
        const s = sayiCoz(olcuSutunu.metin(k), dil)
        return s === null || s.birim === ilk.birim
      })
      if (hepsiAyni) {
        birim = ilk.birim
        birimOnde = ilk.birimOnde
      }
    }
  }
  const olcu = (k: T): number => (olcuSutunu === undefined ? 1 : (sayiCoz(olcuSutunu.metin(k), dil)?.deger ?? 0))

  const sirala = (liste: string[]): string[] => liste.sort((a, b) => (a === '' ? (b === '' ? 0 : 1) : b === '' ? -1 : kars(a, b)))
  const satirlar = sirala([...new Set(kayitlar.map((k) => satirSutunu.metin(k)))])
  let sutunlarDeger: string[] = []
  let digerler = new Set<string>()
  if (sutunSutunu !== undefined) {
    const tum = [...new Set(kayitlar.map((k) => sutunSutunu.metin(k)))]
    if (tum.length > OZET_SUTUN_SINIRI) {
      const toplam = new Map<string, number>()
      for (const k of kayitlar) {
        const d = sutunSutunu.metin(k)
        toplam.set(d, (toplam.get(d) ?? 0) + olcu(k))
      }
      const kalan = [...tum].sort((a, b) => (toplam.get(b) ?? 0) - (toplam.get(a) ?? 0) || kars(a, b)).slice(0, OZET_SUTUN_SINIRI)
      digerler = new Set(tum.filter((d) => !kalan.includes(d)))
      sutunlarDeger = sirala(kalan)
    } else {
      sutunlarDeger = sirala(tum)
    }
  }
  const digerVar = digerler.size > 0
  const sutunSayisi = sutunSutunu === undefined ? 1 : sutunlarDeger.length + (digerVar ? 1 : 0)
  const satirIndeks = new Map(satirlar.map((s, i) => [s, i]))
  const sutunIndeks = new Map(sutunlarDeger.map((s, i) => [s, i]))
  const hucre: Array<Array<number | null>> = satirlar.map(() => Array.from({ length: sutunSayisi }, () => null))
  for (const k of kayitlar) {
    const r = satirIndeks.get(satirSutunu.metin(k))
    if (r === undefined) continue
    let c = 0
    if (sutunSutunu !== undefined) {
      const d = sutunSutunu.metin(k)
      c = digerler.has(d) ? sutunlarDeger.length : (sutunIndeks.get(d) ?? 0)
    }
    const satir = hucre[r]
    if (satir === undefined) continue
    satir[c] = (satir[c] ?? 0) + olcu(k)
  }
  const satirToplam = hucre.map((s) => s.reduce<number>((t, v) => t + (v ?? 0), 0))
  const sutunToplam = Array.from({ length: sutunSayisi }, (_, c) => hucre.reduce<number>((t, s) => t + (s[c] ?? 0), 0))
  return { satirlar, sutunlar: sutunlarDeger, digerVar, hucre, satirToplam, sutunToplam, genel: satirToplam.reduce((t, v) => t + v, 0), birim, birimOnde }
}
