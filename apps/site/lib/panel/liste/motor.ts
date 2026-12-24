import type { ListeDili } from './sayi'
import { SAYFA_BOYUTU, type ListeDurumu, type MotorSutunu, type Sira } from './tipler'

/**
 * Liste motoru (şartname LM-6, LK-13): süzgeç koşulları → arama → sıralama → sıra kaydı → sayfalama. Saf; DOM, saat, ağ yok.
 * İSTEMCİ kipinin çekirdeğidir. Sunucu kipinde aynı iş veritabanında yapılır (`sunucu.ts`).
 */

const kucukTr = (v: string): string => v.toLocaleLowerCase('tr')

/** Varsayılan eşleşme: büyük-küçük harf duyarsız (Türkçe İ/ı dahil), sözcük sırası önemsiz. Ekran DS'in yazım toleranslı aramasını verebilir. */
export function varsayilanEslesme(metin: string, q: string): boolean {
  const parcalar = kucukTr(q).split(/\s+/).filter((p) => p !== '')
  if (parcalar.length === 0) return true
  const m = kucukTr(metin)
  return parcalar.every((p) => m.includes(p))
}

/** Satırın aranabilir metni: eylem olmayan bütün sütunların düz metni (LM-1). */
export function aramaMetni<T>(kayit: T, sutunlar: readonly MotorSutunu<T>[]): string {
  return sutunlar
    .filter((s) => s.eylem !== true)
    .map((s) => s.metin(kayit))
    .filter((m) => m !== '')
    .join(' ')
}

export type EslesmeFonksiyonu = (metin: string, q: string) => boolean

/** `haric`: bu sütunun süzgeci atlanır (kendi sayısını öteki süzgeçlere göre saymak için). */
export function suzgecUygula<T>(
  kayitlar: readonly T[],
  sutunlar: readonly MotorSutunu<T>[],
  suzgec: Readonly<Record<string, string>>,
  haric?: string,
): T[] {
  const kosullar = Object.entries(suzgec)
    .filter(([id, deger]) => id !== haric && deger !== '')
    .map(([id, deger]) => ({ sutun: sutunlar.find((s) => s.id === id), deger }))
    .filter((k): k is { sutun: MotorSutunu<T>; deger: string } => k.sutun !== undefined)
  if (kosullar.length === 0) return [...kayitlar]
  return kayitlar.filter((k) => kosullar.every((c) => (c.sutun.suzgecDeger ?? c.sutun.metin)(k) === c.deger))
}

export function aramaUygula<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], q: string, eslesir: EslesmeFonksiyonu = varsayilanEslesme, metinFn?: (kayit: T) => string): T[] {
  if (q.trim() === '') return [...kayitlar]
  return kayitlar.filter((k) => eslesir(metinFn === undefined ? aramaMetni(k, sutunlar) : metinFn(k), q))
}

/** Türkçe (EN dilde en-GB) karşılaştırma, sayısal doğal sıra (LK-12, LM-6). */
export function karsilastirici(dil: ListeDili): (a: string, b: string) => number {
  const c = new Intl.Collator(dil === 'en' ? 'en-GB' : 'tr-TR', { numeric: true, sensitivity: 'base' })
  return (a, b) => c.compare(a, b)
}

/**
 * Sıralama kararlıdır. Anahtarı olmayan sütun düz metinle sıralanır; boş/null anahtar yöne bakmadan SONA gider.
 */
export function siralaKayit<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[], sira: Sira | null, dil: ListeDili): T[] {
  const kopya = [...kayitlar]
  if (sira === null) return kopya
  const sutun = sutunlar.find((s) => s.id === sira.id)
  if (sutun === undefined) return kopya
  const kars = karsilastirici(dil)
  const yon = sira.yon === 'azalan' ? -1 : 1
  const anahtar = (k: T): number | string | null => {
    if (sutun.siraAnahtar !== undefined) return sutun.siraAnahtar(k)
    const m = sutun.metin(k)
    return m === '' ? null : m
  }
  const bosMu = (a: number | string | null): a is null => a === null || a === '' || (typeof a === 'number' && Number.isNaN(a))
  return kopya
    .map((k, i) => ({ k, i, a: anahtar(k) }))
    .sort((x, y) => {
      const xb = bosMu(x.a)
      const yb = bosMu(y.a)
      if (xb || yb) return xb === yb ? x.i - y.i : xb ? 1 : -1
      const fark =
        typeof x.a === 'number' && typeof y.a === 'number' ? x.a - y.a : typeof x.a === 'number' ? -1 : typeof y.a === 'number' ? 1 : kars(String(x.a), String(y.a))
      return fark !== 0 ? fark * yon : x.i - y.i
    })
    .map((e) => e.k)
}

/** 1 tabanlı sayfa; taşan sayfa son sayfaya kıstırılır. */
export function sayfala<T>(liste: readonly T[], sayfa: number, boyut: number = SAYFA_BOYUTU): { sayfa: number; sayfaSayisi: number; satirlar: T[] } {
  const sayfaSayisi = Math.max(1, Math.ceil(liste.length / boyut))
  const s = Math.min(sayfaSayisi, Math.max(1, Math.trunc(sayfa) || 1))
  return { sayfa: s, sayfaSayisi, satirlar: liste.slice((s - 1) * boyut, s * boyut) }
}

export interface SuzgecDegeri {
  deger: string
  n: number
}

/**
 * Süzgeç sütunu sayıları (LK-3): her değerin sayısı, KENDİ süzgeci hariç öteki süzgeçler ve arama uygulanmış kayıtlar üzerinden.
 * Değerler Türkçe doğal sıradadır; boş değer ("") sayılmaz (süzgeç değeri değildir).
 */
export function suzgecSayilari<T>(
  kayitlar: readonly T[],
  sutunlar: readonly MotorSutunu<T>[],
  durum: ListeDurumu,
  suzgecSutunlari: readonly string[],
  dil: ListeDili,
  eslesir: EslesmeFonksiyonu = varsayilanEslesme,
  tohumlar: Readonly<Record<string, readonly string[]>> = {},
  aramaMetniFn?: (kayit: T) => string,
): Record<string, SuzgecDegeri[]> {
  const kars = karsilastirici(dil)
  const sonuc: Record<string, SuzgecDegeri[]> = {}
  for (const id of suzgecSutunlari) {
    const sutun = sutunlar.find((s) => s.id === id)
    if (sutun === undefined) continue
    const kume = aramaUygula(suzgecUygula(kayitlar, sutunlar, durum.suzgec, id), sutunlar, durum.arama, eslesir, aramaMetniFn)
    const sayac = new Map<string, number>()
    // Tohum değerler 0 sayılı da görünür ve verilen SIRADA kalır (örn. durum kodları).
    const tohum = tohumlar[id] ?? []
    for (const t of tohum) sayac.set(t, 0)
    const degerOku = sutun.suzgecDeger ?? sutun.metin
    for (const k of kume) {
      const m = degerOku(k)
      if (m !== '') sayac.set(m, (sayac.get(m) ?? 0) + 1)
    }
    // Seçili değer kümede 0 satırla kalmış olabilir; blokta görünmeye devam eder (tekrar basınca kalksın diye).
    const secili = durum.suzgec[id]
    if (secili !== undefined && secili !== '' && !sayac.has(secili)) sayac.set(secili, 0)
    const girdiler = [...sayac.entries()]
    const sirali = [...girdiler.filter(([d]) => tohum.includes(d)).sort((a, b) => tohum.indexOf(a[0]) - tohum.indexOf(b[0])), ...girdiler.filter(([d]) => !tohum.includes(d)).sort((a, b) => kars(a[0], b[0]))]
    sonuc[id] = sirali.map(([deger, n]) => ({ deger, n }))
  }
  return sonuc
}

/**
 * LK-4 otomatik süzgeç sütunları: ilk sütun ve eylem sütunu dışında, 2-12 farklı değeri olan, satırların en az %60'ı dolu,
 * değer sayısı dolu satır sayısından az olan en çok 2 sütun; liste en az 4 satırsa.
 */
export function otoSuzgecSutunlari<T>(kayitlar: readonly T[], sutunlar: readonly MotorSutunu<T>[]): string[] {
  if (kayitlar.length < 4) return []
  const sonuc: string[] = []
  sutunlar.forEach((s, i) => {
    if (i === 0 || s.eylem === true || sonuc.length >= 2) return
    const degerler = kayitlar.map((k) => s.metin(k)).filter((m) => m !== '')
    const farkli = new Set(degerler).size
    if (degerler.length >= kayitlar.length * 0.6 && farkli >= 2 && farkli <= 12 && farkli < degerler.length) sonuc.push(s.id)
  })
  return sonuc
}

export interface MotorGirdisi<T> {
  kayitlar: readonly T[]
  sutunlar: readonly MotorSutunu<T>[]
  kimlik: (kayit: T) => string
  durum: ListeDurumu
  dil: ListeDili
  boyut?: number
  eslesir?: EslesmeFonksiyonu
  /** Arama metnini ekran belirler (örn. e-posta ve ürün adları sütun olmasa da aranır); verilmezse eylem dışı sütunların metni. */
  aramaMetni?: (kayit: T) => string
  /** true: sayfalama yok, süzülmüş bütün kayıtlar (gruplu liste, özet tablo; LK-7, LB-11). */
  tumu?: boolean
}

export interface MotorSonucu<T> {
  /** Süzülmüş ve sıralanmış bütün kayıtlar (sayfalanmamış). */
  suzulen: T[]
  /** Süzülmüş ve sıralı kimlikler (sıra kaydı, LK-13). */
  ids: string[]
  n: number
  sayfa: number
  sayfaSayisi: number
  boyut: number
  /** Görünen satırlar (sayfa ya da `tumu`). */
  gorunen: T[]
}

export function motor<T>(g: MotorGirdisi<T>): MotorSonucu<T> {
  const boyut = g.boyut ?? SAYFA_BOYUTU
  const suzulenHam = suzgecUygula(g.kayitlar, g.sutunlar, g.durum.suzgec)
  const arandi = aramaUygula(suzulenHam, g.sutunlar, g.durum.arama, g.eslesir, g.aramaMetni)
  const suzulen = siralaKayit(arandi, g.sutunlar, g.durum.sira, g.dil)
  const ids = suzulen.map(g.kimlik)
  if (g.tumu === true) return { suzulen, ids, n: suzulen.length, sayfa: 1, sayfaSayisi: 1, boyut, gorunen: suzulen }
  const s = sayfala(suzulen, g.durum.sayfa, boyut)
  return { suzulen, ids, n: suzulen.length, sayfa: s.sayfa, sayfaSayisi: s.sayfaSayisi, boyut, gorunen: s.satirlar }
}
