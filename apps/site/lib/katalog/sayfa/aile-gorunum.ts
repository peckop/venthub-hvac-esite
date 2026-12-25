import type { Dil } from '@/lib/dil'
import type { AileSayfasi } from './aile-sayfasi'
import type { SeriModeli, SeriSayfasi, SeriSuzgecGrubu } from './seri-sayfasi'
import { hizAdlandir, SERI_SUZGEC, seriSuzgecGrubu } from './seri-sayfasi'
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
 * "Aynı çap, en yüksek hızda emiş sesi" (AL-37/38): aynı kanal çapında en az iki serinin ses değeri olan çaplar; en çok iki çap (prototip kuralı: küçükten sıralı
 * listenin ilki ve ortancası). Bir serinin o çaptaki değeri = o çaptaki modellerinin en yüksek hızdaki (en yüksek) ses değerlerinin en büyüğü (prototip Aile.dc.html:186); en sessiz seri `enSessiz`.
 * Ses kademesi verisi (`SeriSayfasi.ses`) olmayan seri çubuğa girmez; uydurma değer yok.
 */
export function aileSesKartlari(detay: readonly SeriSayfasi[], adlar: readonly string[], dil: Dil, baslik: (cap: string, mesafe: number | null, olcut: string | null) => string): AileSesKarti[] {
  // (çap, ölçüm mesafesi) -> seri sırası -> değer. Farklı mesafedeki değerler (2 m ve 3 m) aynı kartta kıyaslanmaz ("en sessiz" çubuğu yanlış iddia olurdu, URN-341):
  // her mesafe kendi kartıdır; mesafesi bilinmeyen kademeler ayrı karttır ve başlık mesafe yazmaz.
  const gruplar = new Map<string, { cap: number; mesafe: number | null; olcut: string | null; seriler: Map<number, number> }>()
  detay.forEach((d, i) => {
    for (const s of d.ses) {
      const model = d.modeller.find((m) => m.sku === s.sku)
      const cap = model?.suz[SERI_SUZGEC.cap]
      if (typeof cap !== 'number' || s.hizlar.length === 0) continue
      for (const mesafeGrubu of mesafeyeGoreAyir(s.hizlar, (h) => h.mesafe)) {
        // URN-377 A3: ölçüm ortamı (`ses_lp_olcut`) da kart anahtarıdır; farklı ortamdaki değerler aynı kartta kıyaslanmaz. Ortam yoksa anahtar bugünkü gibidir.
        const ortamlar = new Map<string, number[]>()
        for (const h of mesafeGrubu.kayitlar) ortamlar.set(h.olcut ?? '', [...(ortamlar.get(h.olcut ?? '') ?? []), h.db])
        for (const [olcut, dbler] of ortamlar) {
          const enYuksek = Math.max(...dbler)
          const anahtar = `${cap}|${mesafeGrubu.m ?? ''}|${olcut}`
          const grup = gruplar.get(anahtar) ?? { cap, mesafe: mesafeGrubu.m, olcut: olcut === '' ? null : olcut, seriler: new Map<number, number>() }
          const onceki = grup.seriler.get(i)
          grup.seriler.set(i, onceki === undefined ? enYuksek : Math.max(onceki, enYuksek))
          gruplar.set(anahtar, grup)
        }
      }
    }
  })
  // Prototip (Aile.dc.html:187): uygun çaplar küçükten sıralanır; ikiden fazlaysa listenin ilki ve ortancası (kaç serili olduğuna bakılmaz).
  const uygun = [...gruplar.values()]
    .filter((g) => g.seriler.size >= 2)
    .sort((a, b) => a.cap - b.cap || (a.mesafe ?? Number.POSITIVE_INFINITY) - (b.mesafe ?? Number.POSITIVE_INFINITY) || (a.olcut ?? '').localeCompare(b.olcut ?? '', 'en-US'))
  const secilen = uygun.length > 2 ? [uygun[0], uygun[Math.floor(uygun.length / 2)]].flatMap((g) => (g === undefined ? [] : [g])) : uygun
  return secilen
    .map(({ cap, mesafe, olcut, seriler }) => {
      const enDusuk = Math.min(...seriler.values())
      return {
        baslik: baslik(`Ø${cap}`, mesafe, olcut),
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
