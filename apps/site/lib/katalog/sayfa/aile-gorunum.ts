import type { Dil } from '@/lib/dil'
import type { AileSayfasi } from './aile-sayfasi'
import type { SeriModeli, SeriSayfasi, SeriSuzgecGrubu } from './seri-sayfasi'
import { SERI_SUZGEC } from './seri-sayfasi'

/**
 * Seri ailesi sayfasının bölümlerinin SAF görünüm modeli (URN-312, prototip `Aile.dc.html` aile kipi): okuyucunun (`aileSayfasi`) verdiği alt seri
 * sayfalarından birleşik model listesi, fark satırları, ses çubukları ve seri makalesi sayıları. Yeni okuma yok; yazı yok (etiketler çağıranın
 * sözlüğünden gelir); verisi olmayan alan `null`/boş döner ve çağıran o bölümü ÇİZMEZ (aile sayfasında yer tutucu yok).
 */

const yerelKodu = (dil: Dil): string => (dil === 'tr' ? 'tr-TR' : 'en-GB')
const bin = (n: number, dil: Dil): string => new Intl.NumberFormat(yerelKodu(dil), { maximumFractionDigits: 0 }).format(n)
const ondalik = (n: number, dil: Dil): string => new Intl.NumberFormat(yerelKodu(dil), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)

const aralik = (alt: number, ust: number, dil: Dil): string => (alt === ust ? bin(alt, dil) : `${bin(alt, dil)}–${bin(ust, dil)}`)

/** Alt serilerin model listelerinin birleşimi: sütunlar ilk dolu serininkidir (aynı katalog sütun kümesi), süzgeç seçenekleri birleşir. */
export function aileModelleri(detay: readonly SeriSayfasi[]): { modeller: SeriModeli[]; sutunlar: SeriSayfasi['sutunlar']; suzgecler: SeriSuzgecGrubu[] } {
  const modeller = detay.flatMap((d) => d.modeller)
  const sutunlar = detay.find((d) => d.sutunlar.length > 0)?.sutunlar ?? []
  const gruplar = new Map<string, { baslik: string; secenekler: Map<string | number, { ad: string; n: number }> }>()
  for (const d of detay) {
    for (const g of d.suzgecler) {
      const grup = gruplar.get(g.id) ?? { baslik: g.baslik, secenekler: new Map() }
      for (const o of g.secenekler) {
        const var_ = grup.secenekler.get(o.deger)
        grup.secenekler.set(o.deger, { ad: o.ad, n: (var_?.n ?? 0) + o.n })
      }
      gruplar.set(g.id, grup)
    }
  }
  const suzgecler = [...gruplar.entries()]
    .map(([id, g]) => ({
      id,
      baslik: g.baslik,
      secenekler: [...g.secenekler.entries()]
        .map(([deger, o]) => ({ deger, ad: o.ad, n: o.n }))
        .sort((a, b) => (typeof a.deger === 'number' && typeof b.deger === 'number' ? a.deger - b.deger : String(a.deger).localeCompare(String(b.deger), 'en-US', { numeric: true }))),
    }))
    .filter((g) => g.secenekler.length >= 2)
  return { modeller, sutunlar, suzgecler }
}

/** Seri makalesinin üç sayısı (AL-29): debi aralığı, en yüksek basınç, en düşük ses; veri olmayan sayı çıkmaz. */
export function seriMakaleSayilari(d: SeriSayfasi, dil: Dil, etiket: { debi: string; basinc: string; ses: string }): Array<{ v: string; e: string }> {
  const debiler = d.modeller.flatMap((m) => (m.debi === null ? [] : [m.debi]))
  const sonuc: Array<{ v: string; e: string }> = []
  if (debiler.length > 0) sonuc.push({ v: `${aralik(Math.min(...debiler), Math.max(...debiler), dil)} m³/h`, e: etiket.debi })
  const s = d.ozetSayi
  if (s?.basinc !== null && s?.basinc !== undefined) sonuc.push({ v: `${bin(s.basinc, dil)} Pa`, e: etiket.basinc })
  if (s?.ses !== null && s?.ses !== undefined) sonuc.push({ v: `${ondalik(s.ses, dil)} dB(A)`, e: etiket.ses })
  return sonuc
}

/** Kapak seri kartının alt satırı (AL-26): "200–2.590 m³/h · 37,9 dB(A)"; ikisi de yoksa `null`. */
export function seriKartiKisaMetni(d: SeriSayfasi, dil: Dil): string | null {
  const debiler = d.modeller.flatMap((m) => (m.debi === null ? [] : [m.debi]))
  const parcalar: string[] = []
  if (debiler.length > 0) parcalar.push(`${aralik(Math.min(...debiler), Math.max(...debiler), dil)} m³/h`)
  if (d.ozetSayi?.ses !== null && d.ozetSayi?.ses !== undefined) parcalar.push(`${ondalik(d.ozetSayi.ses, dil)} dB(A)`)
  return parcalar.length === 0 ? null : parcalar.join(' · ')
}

export interface AileFarkSatiri {
  ad: string
  birim?: string
  degerler: Array<string | null>
}

/**
 * Seriler arasındaki fark (AL-33/34): çap, en çok debi, ses, motor; sütun = seri. Bir satırda hiçbir seride değer yoksa satır çıkmaz (CompareTable K7).
 * Değerler seri sayfasının kapak sayaçlarıyla AYNI okuyucudan gelir (`SeriSayfasi.ozet`), aile ile seri aynı sayıyı gösterir.
 */
export function aileFarkSatirlari(detay: readonly SeriSayfasi[], etiket: { cap: string; debi: string; ses: string; motor: string }): AileFarkSatiri[] {
  const motor = (d: SeriSayfasi): string | null => {
    const kume = [...new Set(d.modeller.flatMap((m) => (m.motor === undefined ? [] : [m.motor])))]
    return kume.length === 0 ? null : kume.join(' · ')
  }
  const satirlar: AileFarkSatiri[] = [
    { ad: etiket.cap, birim: 'mm', degerler: detay.map((d) => d.ozet.cap) },
    { ad: etiket.debi, birim: 'm³/h', degerler: detay.map((d) => d.ozet.debi) },
    { ad: etiket.ses, birim: 'dB(A)', degerler: detay.map((d) => d.ozet.ses) },
    { ad: etiket.motor, degerler: detay.map(motor) },
  ]
  return satirlar.filter((s) => s.degerler.some((v) => v !== null && v !== ''))
}

export interface AileSesSatiri {
  ad: string
  deger: string
  oran: number
  enSessiz: boolean
}

export interface AileSesKarti {
  baslik: string
  satirlar: AileSesSatiri[]
}

/** Prototipin çubuk ölçeği (AL-38): değer/80, en az %4 (Math.max(4, değer/80·100)); çubuk bileşeni 0-1 bekler. */
export const sesOrani = (db: number): number => Math.max(4, (db / 80) * 100) / 100

/**
 * "Aynı çap, en yüksek hızda emiş sesi" (AL-37/38): aynı kanal çapında en az iki serinin ses değeri olan çaplar; en çok iki çap (çok serili olan önce, eşitte
 * küçük çap). Bir serinin o çaptaki değeri = o çaptaki modellerinin en yüksek hızdaki (en yüksek) ses değerlerinin en küçüğü; en sessiz seri `enSessiz`.
 * Ses kademesi verisi (`SeriSayfasi.ses`) olmayan seri çubuğa girmez; uydurma değer yok.
 */
export function aileSesKartlari(detay: readonly SeriSayfasi[], adlar: readonly string[], dil: Dil, baslik: (cap: string) => string): AileSesKarti[] {
  // cap -> seri sırası -> değer
  const caplar = new Map<number, Map<number, number>>()
  detay.forEach((d, i) => {
    for (const s of d.ses) {
      const model = d.modeller.find((m) => m.sku === s.sku)
      const cap = model?.suz[SERI_SUZGEC.cap]
      if (typeof cap !== 'number' || s.hizlar.length === 0) continue
      const enYuksek = Math.max(...s.hizlar.map((h) => h.db))
      const satir = caplar.get(cap) ?? new Map<number, number>()
      const onceki = satir.get(i)
      satir.set(i, onceki === undefined ? enYuksek : Math.min(onceki, enYuksek))
      caplar.set(cap, satir)
    }
  })
  return [...caplar.entries()]
    .filter(([, seriler]) => seriler.size >= 2)
    .sort((a, b) => b[1].size - a[1].size || a[0] - b[0])
    .slice(0, 2)
    .map(([cap, seriler]) => {
      const enDusuk = Math.min(...seriler.values())
      return {
        baslik: baslik(`Ø${cap}`),
        satirlar: [...seriler.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([i, db]) => ({ ad: adlar[i] ?? '', deger: `${ondalik(db, dil)} dB(A)`, oran: sesOrani(db), enSessiz: db === enDusuk })),
      }
    })
}

/** Kıyas tablosu için ("Serileri kıyasla", AL-44): model sayısı ve aralıklar (serinin modellerinden). */
export function aileKiyasSatirlari(a: AileSayfasi, etiket: { modeller: string; cap: string; debi: string; basinc: string; ses: string }, dil: Dil): AileFarkSatiri[] {
  const aralikMetni = (alt: number | null, ust: number | null): string | null => (alt === null || ust === null ? null : aralik(alt, ust, dil))
  const satirlar: AileFarkSatiri[] = [
    { ad: etiket.modeller, degerler: a.detay.map((d) => bin(d.modelSayisi, dil)) },
    { ad: etiket.cap, birim: 'mm', degerler: a.detay.map((d) => d.ozet.cap) },
    {
      ad: etiket.debi,
      birim: 'm³/h',
      degerler: a.detay.map((d) => {
        const debiler = d.modeller.flatMap((m) => (m.debi === null ? [] : [m.debi]))
        return debiler.length === 0 ? null : aralikMetni(Math.min(...debiler), Math.max(...debiler))
      }),
    },
    { ad: etiket.basinc, birim: 'Pa', degerler: a.detay.map((d) => d.ozet.basinc) },
    { ad: etiket.ses, birim: 'dB(A)', degerler: a.detay.map((d) => d.ozet.ses) },
  ]
  return satirlar.filter((s) => s.degerler.some((v) => v !== null && v !== ''))
}

/**
 * "Fan performansı" grafiğinin varsayılan modeli (AL-40): ihtiyaç girilmemişken ailenin eğrisi olan en büyük (en yüksek debili) modeli; ihtiyaç girilince
 * model seçimi bağlamdan (`useSeriEgriModeli`) gelir. Hiçbir modelde eğri yoksa `null` (bölüm çizilmez).
 */
export function aileVarsayilanEgri(detay: readonly SeriSayfasi[]): { sku: string; ad: string; cap?: number; kademeler: SeriModeli['egri'] } | null {
  let en: SeriModeli | null = null
  for (const d of detay) {
    for (const m of d.modeller) {
      if (m.egri.length === 0) continue
      if (en === null || (m.debi ?? -1) > (en.debi ?? -1)) en = m
    }
  }
  if (en === null) return null
  const cap = en.suz[SERI_SUZGEC.cap]
  return { sku: en.sku, ad: en.ad, ...(typeof cap === 'number' ? { cap } : {}), kademeler: en.egri }
}
