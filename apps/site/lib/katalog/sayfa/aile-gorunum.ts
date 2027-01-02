import type { Dil } from '@/lib/dil'
import type { OlcuAraligi, SeriModeli, SeriSayfasi, SeriSuzgecGrubu } from './seri-sayfasi'
import { hizAdlandir, SERI_SUZGEC, seriSuzgecGrubu } from './seri-sayfasi'
import type { SutunKodu } from './kart-ozellikleri'
import { mesafeyeGoreAyir } from './ses-mesafe'

/**
 * Seri ailesi sayfasının bölümlerinin SAF görünüm modeli (URN-312, prototip `Aile.dc.html` aile kipi): okuyucunun (`aileSayfasi`) verdiği alt seri
 * sayfalarından birleşik model listesi, fark satırları, ses çubukları ve seri makalesi sayıları. Yeni okuma yok; yazı yok (etiketler çağıranın
 * sözlüğünden gelir); verisi olmayan alan `null`/boş döner ve çağıran o bölümü ÇİZMEZ (aile sayfasında yer tutucu yok).
 */

const yerelKodu = (dil: Dil): string => (dil === 'tr' ? 'tr-TR' : 'en-GB')
const bin = (n: number, dil: Dil): string => new Intl.NumberFormat(yerelKodu(dil), { maximumFractionDigits: 0 }).format(n)
const ondalik = (n: number, dil: Dil): string => new Intl.NumberFormat(yerelKodu(dil), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)

const aralik = (alt: number, ust: number, dil: Dil): string => (alt === ust ? bin(alt, dil) : `${bin(alt, dil)}–${bin(ust, dil)}`)

/** Aile listesinin süzgeç başlıkları (sözlükten; boş başlık çizilmez). */
export interface AileSuzgecEtiketi {
  seri: string
  cap: string
  koruma: string
  motor: string
  /**
   * Fan eğrisi kademe adı (prototip `Aile.dc.html:114` `kad`: `A('ds.n-hiz', { n: i + 1 })`): verilirse kademe adı veri etiketinden (Min/Orta/Maks) değil
   * eğri sırasından gelir ("1. hız"). Verilmezse veri etiketi aynen kalır.
   */
  hiz?: (n: number) => string
}

/** Süzgeç kimlikleri: seri ve motor (AL-32, prototip `Aile.dc.html:117`); çap ve koruma seri sayfasıyla aynı (`SERI_SUZGEC`). */
export const AILE_SUZGEC = { seri: 'seri', motor: 'motor' } as const

/**
 * Alt serilerin model listelerinin birleşimi (AL-32): TEK sütun kümesi (her serinin sütunlarının kesişimi, ilk serinin sırasıyla; değeri hiçbir
 * modelde olmayan sütun düşer), her modelin değeri kendi serisinin sütun sırasından kümeye taşınır (karışık kategorili ailede değer yanlış
 * başlığın altına düşmez). Süzgeçler BİRLEŞİK modeller üzerinde bir kez kurulur: Ürün (seri; birden çok seri varsa), kanal çapı, koruma sınıfı, motor;
 * seçeneği 2'den az olan grup çizilmez.
 */
export function aileModelleri(
  detay: readonly SeriSayfasi[],
  etiket: AileSuzgecEtiketi,
  seriAdlari: readonly string[],
): { modeller: SeriModeli[]; sutunlar: SeriSayfasi['sutunlar']; suzgecler: SeriSuzgecGrubu[] } {
  const dolu = detay.filter((d) => d.sutunlar.length > 0)
  const ilk = dolu[0]
  const kume = ilk === undefined ? [] : ilk.sutunlar.filter((k) => dolu.every((d) => d.sutunlar.includes(k)))
  const tumu = detay.flatMap((d, i) =>
    d.modeller.map((m): SeriModeli => {
      const degerler = kume.map((k) => {
        const yer = d.sutunlar.indexOf(k)
        return (yer < 0 ? undefined : m.degerler[yer]) ?? { v: null }
      })
      return { ...m, degerler, egri: hizAdlandir(m.egri, etiket.hiz), suz: { ...m.suz, [AILE_SUZGEC.seri]: seriAdlari[i] ?? d.ad, ...(m.motor === undefined ? {} : { [AILE_SUZGEC.motor]: m.motor }) } }
    }),
  )
  // Değeri hiçbir modelde olmayan sütun düşer (başlığı boş kalan sütun çizilmez).
  const tutulan = kume.map((_, j) => j).filter((j) => tumu.some((m) => m.degerler[j]?.v != null))
  const sutunlar = tutulan.map((j) => kume[j]).flatMap((k) => (k === undefined ? [] : [k]))
  const modeller = tumu.map((m) => ({ ...m, degerler: tutulan.map((j) => m.degerler[j] ?? { v: null }) }))
  const capAdli = (g: SeriSuzgecGrubu): SeriSuzgecGrubu => ({ ...g, secenekler: g.secenekler.map((o) => (typeof o.deger === 'number' ? { ...o, ad: `\u00D8${o.deger} mm` } : o)) })
  const gruplar = [
    ...(detay.length > 1 ? [seriSuzgecGrubu(modeller, AILE_SUZGEC.seri, etiket.seri)] : []),
    // Sıra prototip Aile.dc.html (1366 ölçümü, URN-370): Ürün · Motor · Kanal çapı · Koruma sınıfı.
    seriSuzgecGrubu(modeller, AILE_SUZGEC.motor, etiket.motor),
    capAdli(seriSuzgecGrubu(modeller, SERI_SUZGEC.cap, etiket.cap)),
    seriSuzgecGrubu(modeller, SERI_SUZGEC.koruma, etiket.koruma),
  ]
  const suzgecler = gruplar.filter((g) => g.secenekler.length > 1)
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
 * Prototip her satırı serinin TÜM modellerinin alt-üst aralığı olarak yazar (`Aile.dc.html:113` `rg`: 0 ondalık, "Ø" öneki yok, tek değer aralık olmaz):
 * Çap 100–315, En çok debi 200–2.740, Ses 38–62. Aralıklar kapak sayaçlarıyla AYNI model ölçülerinden gelir (`SeriSayfasi.aralik`, `seriOlcuAraligi`).
 */
export function aileFarkSatirlari(detay: readonly SeriSayfasi[], etiket: { cap: string; debi: string; ses: string; motor: string }, dil: Dil): AileFarkSatiri[] {
  const yaz = (a: OlcuAraligi | null | undefined): string | null => (a === null || a === undefined ? null : aralik(a.alt, a.ust, dil))
  const motor = (d: SeriSayfasi): string | null => {
    const kume = [...new Set(d.modeller.flatMap((m) => (m.motor === undefined ? [] : [m.motor])))]
    return kume.length === 0 ? null : kume.join(' · ')
  }
  const satirlar: AileFarkSatiri[] = [
    { ad: etiket.cap, birim: 'mm', degerler: detay.map((d) => yaz(d.aralik?.cap)) },
    { ad: etiket.debi, birim: 'm³/h', degerler: detay.map((d) => yaz(d.aralik?.debi)) },
    { ad: etiket.ses, birim: 'dB(A)', degerler: detay.map((d) => yaz(d.aralik?.ses)) },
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
 * "Aynı çap, en yüksek hızda emiş sesi" (AL-37/38): aynı kanal çapında en az iki serinin ses değeri olan çaplar; en çok iki çap (prototip kuralı: küçükten sıralı
 * listenin ilki ve ortancası). Bir serinin o çaptaki değeri = o çaptaki modellerinin en yüksek hızdaki (en yüksek) ses değerlerinin en büyüğü (prototip Aile.dc.html:186); en sessiz seri `enSessiz`.
 * Ses kademesi verisi (`SeriSayfasi.ses`) olmayan seri çubuğa girmez; uydurma değer yok.
 */
export function aileSesKartlari(detay: readonly SeriSayfasi[], adlar: readonly string[], dil: Dil, baslik: (cap: string, mesafe: number | null, seriSiralari: readonly number[]) => string): AileSesKarti[] {
  // (çap, ölçüm mesafesi) -> seri sırası -> değer. Farklı mesafedeki değerler (2 m ve 3 m) aynı kartta kıyaslanmaz ("en sessiz" çubuğu yanlış iddia olurdu, URN-341):
  // her mesafe kendi kartıdır; mesafesi bilinmeyen kademeler ayrı karttır ve başlık mesafe yazmaz.
  const gruplar = new Map<string, { cap: number; mesafe: number | null; seriler: Map<number, number> }>()
  detay.forEach((d, i) => {
    for (const s of d.ses) {
      const model = d.modeller.find((m) => m.sku === s.sku)
      const cap = model?.suz[SERI_SUZGEC.cap]
      if (typeof cap !== 'number' || s.hizlar.length === 0) continue
      for (const mesafeGrubu of mesafeyeGoreAyir(s.hizlar, (h) => h.mesafe)) {
        const enYuksek = Math.max(...mesafeGrubu.kayitlar.map((h) => h.db))
        const anahtar = `${cap}|${mesafeGrubu.m ?? ''}`
        const grup = gruplar.get(anahtar) ?? { cap, mesafe: mesafeGrubu.m, seriler: new Map<number, number>() }
        const onceki = grup.seriler.get(i)
        grup.seriler.set(i, onceki === undefined ? enYuksek : Math.max(onceki, enYuksek))
        gruplar.set(anahtar, grup)
      }
    }
  })
  // Prototip (Aile.dc.html:187): uygun çaplar küçükten sıralanır; ikiden fazlaysa listenin ilki ve ortancası (kaç serili olduğuna bakılmaz).
  const uygun = [...gruplar.values()]
    .filter((g) => g.seriler.size >= 2)
    .sort((a, b) => a.cap - b.cap || (a.mesafe ?? Number.POSITIVE_INFINITY) - (b.mesafe ?? Number.POSITIVE_INFINITY))
  const secilen = uygun.length > 2 ? [uygun[0], uygun[Math.floor(uygun.length / 2)]].flatMap((g) => (g === undefined ? [] : [g])) : uygun
  return secilen
    .map(({ cap, mesafe, seriler }) => {
      const enDusuk = Math.min(...seriler.values())
      return {
        // Üçüncü argüman kartı oluşturan serilerin sırasıdır: altyazı "serbest alan" iddiasını yalnız TÜM serilerin kaynağı doğrulanmışsa yazar.
        baslik: baslik(`Ø${cap}`, mesafe, [...seriler.keys()].sort((a, b) => a - b)),
        satirlar: [...seriler.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([i, db]) => ({ ad: adlar[i] ?? '', deger: `${ondalik(db, dil)} dB(A)`, oran: sesOrani(db), enSessiz: db === enDusuk })),
      }
    })
}

/**
 * Kıyas tablosundaki liste değerini sayıya çevirir (prototip `Aile.dc.html:174` `sayiOf`). Değer `bicimle` ile dilin biçimindedir: TR "2.590,5",
 * EN "2,590.5". Sayı yoksa `null`.
 */
function sayiOku(v: string | null | undefined, dil: Dil): number | null {
  if (v === null || v === undefined || v === '') return null
  const t = v.replace(/\s/g, '').match(/[\d.,]+/)
  if (t === null) return null
  const x = dil === 'tr' ? t[0].replace(/\./g, '').replace(',', '.') : t[0].replace(/,/g, '')
  const n = Number.parseFloat(x)
  return Number.isFinite(n) ? n : null
}

/**
 * Kıyas tablosu için ("Serileri kıyasla", AL-44; prototip `Aile.dc.html:175` `serikiyas`, URN-410): "Modeller" satırı + ailenin liste sütunlarının İLK ÜÇÜ
 * (prototip `KT.kol(tür).slice(0, 3)`); her seri için o sütunun modellerdeki en küçük–en büyük değeri, birimiyle ("37,9–62,2 dB(A)"; tek değer aralık
 * yazılmaz). Çap satırı ve birim sütunu yok (birim değerin içinde). Hiçbir seride değeri olmayan sütun satırı çıkmaz.
 */
export function aileKiyasSatirlari(detay: readonly SeriSayfasi[], etiket: { modeller: string; sutun: (kod: SutunKodu) => string }, dil: Dil): AileFarkSatiri[] {
  const ilk = detay.find((d) => d.sutunlar.length > 0)
  const kume = ilk === undefined ? [] : ilk.sutunlar.filter((k) => detay.every((d) => d.sutunlar.length === 0 || d.sutunlar.includes(k))).slice(0, 3)
  const sayi = new Intl.NumberFormat(yerelKodu(dil), { maximumFractionDigits: 1 })
  const satirlar: AileFarkSatiri[] = [{ ad: etiket.modeller, degerler: detay.map((d) => bin(d.modelSayisi, dil)) }]
  for (const k of kume) {
    const degerler = detay.map((d) => {
      const yer = d.sutunlar.indexOf(k)
      if (yer < 0) return null
      const hucreler = d.modeller.flatMap((m) => {
        const h = m.degerler[yer]
        const n = sayiOku(h?.v, dil)
        return n === null ? [] : [{ n, birim: h?.birim }]
      })
      if (hucreler.length === 0) return null
      const alt = Math.min(...hucreler.map((h) => h.n))
      const ust = Math.max(...hucreler.map((h) => h.n))
      const birim = hucreler.find((h) => h.birim !== undefined && h.birim !== '')?.birim
      return `${alt === ust ? sayi.format(alt) : `${sayi.format(alt)}–${sayi.format(ust)}`}${birim === undefined ? '' : ` ${birim}`}`
    })
    if (degerler.some((v) => v !== null)) satirlar.push({ ad: etiket.sutun(k), degerler })
  }
  return satirlar
}

/**
 * "Fan performansı" grafiğinin varsayılan modeli (AL-40; prototip Aile.dc.html:124 `egriliM[egriliM.length - 1]`): ihtiyaç girilmemişken eğrisi olan
 * modellerin SONUNCUSU (seri ve model sırasıyla; bir model adı ya da debi sabitlenmez); ihtiyaç girilince model seçimi bağlamdan (`useSeriEgriModeli`) gelir.
 * Hiçbir modelde eğri yoksa `null` (bölüm çizilmez).
 */
export function aileVarsayilanEgri(detay: readonly SeriSayfasi[], hizAdi?: (n: number) => string): { sku: string; ad: string; cap?: number; kademeler: SeriModeli['egri'] } | null {
  let en: SeriModeli | null = null
  for (const d of detay) {
    for (const m of d.modeller) {
      if (m.egri.length === 0) continue
      en = m
    }
  }
  if (en === null) return null
  const cap = en.suz[SERI_SUZGEC.cap]
  return { sku: en.sku, ad: en.ad, ...(typeof cap === 'number' ? { cap } : {}), kademeler: hizAdlandir(en.egri, hizAdi) }
}
