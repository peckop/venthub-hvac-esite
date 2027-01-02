import type { TeknikVeri } from '@/lib/panel/teknik-alanlar/tipler'

/**
 * Ürün kartı Teknik sekmesi için özellik sözlüğü (URN-404; UK-10, VB-9): alan adı (TR/EN), birim ve grup. Okuma `lib/panel/teknik-alanlar/okuma.ts`'tedir
 * (`teknikAlanlariOku`, yönetici okuma politikası; yazma yok); burada yalnız YAYINDA satırlar sunucudan istemciye gidecek DÜZ biçime indirilir
 * (Map gibi serileşmeyen yapı yok). Sözlükte karşılığı olmayan anahtar ham anahtarla "Diğer" grubunda kalır (uydurma ad yazılmaz).
 */

export interface KartSozlukAlani {
  anahtar: string
  etiketTr: string
  etiketEn: string | null
  birim: string | null
  grup: string
  sira: number
}

export interface KartSozlukGrubu {
  kod: string
  etiketTr: string
  etiketEn: string | null
  sira: number
}

export interface KartSozlugu {
  alanlar: readonly KartSozlukAlani[]
  gruplar: readonly KartSozlukGrubu[]
}

export function kartSozluguKur(veri: TeknikVeri): KartSozlugu {
  const gruplar = veri.gruplar.filter((g) => g.yayinda).map((g): KartSozlukGrubu => ({ kod: g.kod, etiketTr: g.etiketTr, etiketEn: g.etiketEn, sira: g.sira }))
  const kodlar = new Set(gruplar.map((g) => g.kod))
  const alanlar = veri.ozellikler
    .filter((o) => o.yayinda && kodlar.has(o.grup))
    .map((o): KartSozlukAlani => ({ anahtar: o.anahtar, etiketTr: o.etiketTr, etiketEn: o.etiketEn, birim: o.birim, grup: o.grup, sira: o.sira }))
  return { alanlar, gruplar }
}

const ilkUcKirp = (s: string): string => s.trim().toLocaleLowerCase('tr')

/**
 * UK-22 teknik ölçütü için ürünün türünün liste sütunlarındaki (`katalog_kategori.kart_kolonlari`) ilk üç alan anahtarı. Kartta tür kimliği yok, yalnız
 * liste satırından gelen tür ADI var; bu yüzden tür adı (TR, yoksa EN) tür satırının adıyla EŞLEŞTİRİLİR (büyük/küçük harf ve boşluk farkı yok sayılır).
 * Eşleşme yoksa, ad birden çok türle eşleşiyorsa (belirsiz) ya da türün liste sütunu yoksa `null` döner: çağıran "hiç teknik değer yok" ölçütüne düşer.
 */
export function turIlkUcAlan(veri: TeknikVeri, turAdTr: string | null, turAdEn: string | null): readonly string[] | null {
  const kolonlar = turKolonlari(veri, turAdTr, turAdEn)
  return kolonlar === null ? null : kolonlar.slice(0, 3)
}

/**
 * Ürünün türünün liste sütunlarının TAMAMI (`katalog_kategori.kart_kolonlari`, listedeki sırayla; URN-423 Teknik sekmesi sırası ve "listede görünür" bayrağı).
 * Tür eşleştirmesi `turIlkUcAlan` ile aynıdır (ad, büyük/küçük harf ve boşluk farkı yok sayılır); eşleşme yoksa, belirsizse ya da sütun listesi boşsa `null`:
 * sıra uydurulmaz, çağıran sözlük sırasına düşer.
 */
function turEsle(veri: TeknikVeri, turAdTr: string | null, turAdEn: string | null): TeknikVeri['turler'][number] | null {
  const k = turAdTr !== null ? ilkUcKirp(turAdTr) : null
  const e = turAdEn !== null ? ilkUcKirp(turAdEn) : null
  const eslesen = veri.turler.filter((t) => (k !== null && ilkUcKirp(t.adTr) === k) || (k === null && e !== null && t.adEn !== null && ilkUcKirp(t.adEn) === e))
  return eslesen.length === 1 ? (eslesen[0] ?? null) : null
}

export function turKolonlari(veri: TeknikVeri, turAdTr: string | null, turAdEn: string | null): readonly string[] | null {
  const kolonlar = turEsle(veri, turAdTr, turAdEn)?.kartKolonlari ?? []
  return kolonlar.length === 0 ? null : kolonlar
}

/** Türün kategori `kod`u (vitrin kartının sütun seçimi bununla yapılır; URN-423 Genel özeti). Tür adı aynı eşleştirmeyle çözülür; eşleşme yoksa ya da belirsizse `null`. */
export function turKodu(veri: TeknikVeri, turAdTr: string | null, turAdEn: string | null): string | null {
  return turEsle(veri, turAdTr, turAdEn)?.kod ?? null
}

export interface TeknikGrupSatiri {
  anahtar: string
  /** Sözlük adı (dile göre) ya da çözülemediyse ham anahtar. */
  ad: string
  cozuldu: boolean
  /** Anahtar türün liste sütunlarındadır (`kart_kolonlari`): "listede görünür". Sütun listesi yoksa `false`. */
  listede: boolean
}

export interface TeknikGrubu {
  /** Sözlük grup kodu; `null` = sözlükte karşılığı olmayan anahtarların grubu ("Diğer"). */
  kod: string | null
  ad: string | null
  satirlar: readonly TeknikGrupSatiri[]
}

const dile = (tr: string, en: string | null, dil: 'tr' | 'en'): string => (dil === 'en' && en !== null && en !== '' ? en : tr)

/**
 * Kartın teknik anahtarlarını sözlük grubuna böler (saf). Grup sırası sözlük `sira`sı (sonra kod), grup içi sıra alan `sira`sı (sonra ad, sonra anahtar);
 * çözülemeyen anahtarlar sonda `kod: null` grubunda ("ek özellik"), anahtar sırasıyla. Sözlük `null` (okunamadı) ise tek `kod: null` grubu döner.
 *
 * URN-423: `listeKolonlari` (türün `kart_kolonlari`'ı, sıralı) verilirse sözlükte adı olan DOLU anahtarlar önce o sütun sırasıyla gelir (grup içinde ve
 * gruplar arasında: grup, ilk sıralı üyesinin sırasıyla yerleşir), sütunda olmayanlar sözlük sırasıyla ardından; sütundaki ama kartta değeri olmayan anahtar
 * uydurulmaz (yalnız `anahtarlar`daki satır çizilir). `listede` bayrağı sözlükte olmayan anahtarda da sütun üyeliğidir. Liste `null` ya da boşsa sıra değişmez.
 */
export function teknikGruplari(anahtarlar: readonly string[], sozluk: KartSozlugu | null, dil: 'tr' | 'en', listeKolonlari: readonly string[] | null = null): readonly TeknikGrubu[] {
  if (anahtarlar.length === 0) return []
  const sutunSirasi = new Map((listeKolonlari ?? []).map((a, i) => [a, i] as const))
  const sutundaMi = (anahtar: string): boolean => sutunSirasi.has(anahtar)
  const sira = (anahtar: string): number => sutunSirasi.get(anahtar) ?? Number.POSITIVE_INFINITY
  const alanlar = new Map((sozluk?.alanlar ?? []).map((a) => [a.anahtar, a]))
  const gruplar = new Map<string, Array<{ a: KartSozlukAlani; ad: string }>>()
  const digerleri: TeknikGrupSatiri[] = []
  for (const anahtar of anahtarlar) {
    const a = alanlar.get(anahtar)
    if (a === undefined) {
      digerleri.push({ anahtar, ad: anahtar, cozuldu: false, listede: sutundaMi(anahtar) })
      continue
    }
    const liste = gruplar.get(a.grup) ?? []
    liste.push({ a, ad: dile(a.etiketTr, a.etiketEn, dil) })
    gruplar.set(a.grup, liste)
  }
  const sonuc: TeknikGrubu[] = []
  const enKucukSira = (liste: Array<{ a: KartSozlukAlani }>): number => Math.min(...liste.map((x) => sira(x.a.anahtar)))
  const sirali = [...(sozluk?.gruplar ?? [])].filter((g) => gruplar.has(g.kod))
  sirali.sort((x, y) => {
    const sx = enKucukSira(gruplar.get(x.kod) ?? [])
    const sy = enKucukSira(gruplar.get(y.kod) ?? [])
    if (sx !== sy) return sx < sy ? -1 : 1
    return x.sira - y.sira || x.kod.localeCompare(y.kod, 'en')
  })
  for (const g of sirali) {
    const liste = gruplar.get(g.kod) ?? []
    liste.sort((x, y) => {
      const rx = sira(x.a.anahtar)
      const ry = sira(y.a.anahtar)
      if (rx !== ry) return rx < ry ? -1 : 1
      return x.a.sira - y.a.sira || x.ad.localeCompare(y.ad, dil) || x.a.anahtar.localeCompare(y.a.anahtar, 'en')
    })
    sonuc.push({ kod: g.kod, ad: dile(g.etiketTr, g.etiketEn, dil), satirlar: liste.map((x) => ({ anahtar: x.a.anahtar, ad: x.ad, cozuldu: true, listede: sutundaMi(x.a.anahtar) })) })
  }
  if (digerleri.length > 0) sonuc.push({ kod: null, ad: null, satirlar: digerleri })
  return sonuc
}
