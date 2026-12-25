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
