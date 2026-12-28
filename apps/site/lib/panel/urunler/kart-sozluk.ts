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
  const ara = (tr: string | null, en: string | null): TeknikVeri['turler'] => {
    const k = tr !== null ? ilkUcKirp(tr) : null
    const e = en !== null ? ilkUcKirp(en) : null
    return veri.turler.filter((t) => (k !== null && ilkUcKirp(t.adTr) === k) || (k === null && e !== null && t.adEn !== null && ilkUcKirp(t.adEn) === e))
  }
  const eslesen = ara(turAdTr, turAdEn)
  if (eslesen.length !== 1) return null
  const kolonlar = eslesen[0]?.kartKolonlari.slice(0, 3) ?? []
  return kolonlar.length === 0 ? null : kolonlar
}

export interface TeknikGrupSatiri {
  anahtar: string
  /** Sözlük adı (dile göre) ya da çözülemediyse ham anahtar. */
  ad: string
  cozuldu: boolean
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
 * çözülemeyen anahtarlar sonda `kod: null` grubunda, anahtar sırasıyla. Sözlük `null` (okunamadı) ise tek `kod: null` grubu döner.
 */
export function teknikGruplari(anahtarlar: readonly string[], sozluk: KartSozlugu | null, dil: 'tr' | 'en'): readonly TeknikGrubu[] {
  if (anahtarlar.length === 0) return []
  const alanlar = new Map((sozluk?.alanlar ?? []).map((a) => [a.anahtar, a]))
  const gruplar = new Map<string, Array<{ a: KartSozlukAlani; ad: string }>>()
  const digerleri: TeknikGrupSatiri[] = []
  for (const anahtar of anahtarlar) {
    const a = alanlar.get(anahtar)
    if (a === undefined) {
      digerleri.push({ anahtar, ad: anahtar, cozuldu: false })
      continue
    }
    const liste = gruplar.get(a.grup) ?? []
    liste.push({ a, ad: dile(a.etiketTr, a.etiketEn, dil) })
    gruplar.set(a.grup, liste)
  }
  const sonuc: TeknikGrubu[] = []
  for (const g of [...(sozluk?.gruplar ?? [])].sort((x, y) => x.sira - y.sira || x.kod.localeCompare(y.kod, 'en'))) {
    const liste = gruplar.get(g.kod)
    if (liste === undefined) continue
    liste.sort((x, y) => x.a.sira - y.a.sira || x.ad.localeCompare(y.ad, dil) || x.a.anahtar.localeCompare(y.a.anahtar, 'en'))
    sonuc.push({ kod: g.kod, ad: dile(g.etiketTr, g.etiketEn, dil), satirlar: liste.map((x) => ({ anahtar: x.a.anahtar, ad: x.ad, cozuldu: true })) })
  }
  if (digerleri.length > 0) sonuc.push({ kod: null, ad: null, satirlar: digerleri })
  return sonuc
}
