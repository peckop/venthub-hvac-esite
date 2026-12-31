/**
 * Emiş menfezi, ses hedefi ve hız sınırı tabloları (TSR-336). Tek kaynak: MVZ-42 yöntem dosyası (`hesap-yontemi-menfez-kanal-2026-12-31.md`,
 * OPS-1008 onaylı); her satır oradaki kaynağını taşır. Buraya kaynaksız satır eklenmez. Saf veri: sözlüğe, rotaya, ağa ulaşmaz.
 * Marka adı yalnız bu dosyadaki kaynak alanında durur, ekrana yazılmaz (ekranda "yaygın boyut").
 */

/** Katalog noktası: menfez başına debi (m³/h), basınç kaybı (Pa), A ağırlıklı ses gücü (dB). `lwUst`: katalogda "<20" yazar, üst değer alındı. */
export interface MenfezNoktasi { q: number; dp: number; lw: number; lwUst?: true; kaynak: string }
export type MenfezKimligi = '500x300' | '595x595'
export interface MenfezBoyu {
  id: MenfezKimligi
  /** Dış ölçü, mm */
  en: number
  boy: number
  /** Serbest alan, m² */
  ak: number
  /** Debiye göre artan */
  noktalar: readonly MenfezNoktasi[]
}
const AR = 'Lindab AR-11 (2024-11-06) s.5, 500×300 duvar menfezi'
const AEC = 'Lindab AEC-11/12 (2024-10-09) s.4/6, 595×595 tavan menfezi, 0° egzoz'
/** Küçükten büyüğe. */
export const MENFEZ_BOYLARI: readonly [MenfezBoyu, ...MenfezBoyu[]] = [
  {
    id: '500x300', en: 500, boy: 300, ak: 0.043,
    noktalar: [
      { q: 300, dp: 5, lw: 20, lwUst: true, kaynak: AR },
      { q: 350, dp: 6, lw: 22, kaynak: AR },
      { q: 400, dp: 8, lw: 25, kaynak: AR },
    ],
  },
  {
    id: '595x595', en: 595, boy: 595, ak: 0.319,
    noktalar: [
      { q: 1600, dp: 2, lw: 20, lwUst: true, kaynak: AEC },
      { q: 2400, dp: 4, lw: 28, kaynak: AEC },
      { q: 4200, dp: 12, lw: 46, kaynak: AEC },
    ],
  },
]

/** Seçim payı: menfez hedefin 5 dB altında seçilir. AIVC TN52 s.36. */
export const SES_PAYI = 5
/** 35 dB(A) odada menfez başına ses gücü sınırı: 1 adet 35, 2 adet 32, 3 adet 30 (AIVC TN52 Tab.2.14) = 35 − 10·lg n. */
export const TEK_MENFEZ_LW = 35

/** Mekân türü: ses hedefini, ana kanal ve kol hız sınırını seçer. */
export type MekanTuru = 'ozel-ofis' | 'acik-ofis' | 'toplanti' | 'derslik' | 'yatak' | 'lokanta' | 'konut' | 'atolye' | 'genel' | 'ticari-mutfak'
export interface MekanTuruKaydi {
  /** Odada ses hedefi, dB(A); kaynağı yoksa null (ekrana hedef yazılmaz) */
  hedef: number | null
  /** Ana kanal ve kol hız sınırı, m/s (gres kanalında bandın üst ucu) */
  ana: number
  kol: number
  /** Gres taşıyan kanal: çap hız bandından seçilir, menfez yerine davlumbaz vardır */
  gres?: true
  sesKaynagi: string | null
  hizKaynagi: string
}
const HIZ = 'Bilgili vd., Adana MYO 2005 Çizelge 2.4 (Carrier aktarımı), Ekonomik Kriter, dönüş kanalı: '
/* Endüstri satırı ana kanalda 9 m/s verir; alçak basınç kanalında azami 8 m/s (VA HVAC DM 3.7.1.11) daha sıkıdır, o alındı. */
export const MEKAN_TURLERI: Readonly<Record<MekanTuru, MekanTuruKaydi>> = {
  'ozel-ofis': { hedef: 35, ana: 7.5, kol: 6, sesKaynagi: 'UFC 3-450-01 2022 Tab.3-1 (NC 30 / 35 dB(A)); EN 16798-1 kat. II 35', hizKaynagi: HIZ + 'özel ofis, kütüphane' },
  'acik-ofis': { hedef: 40, ana: 7.5, kol: 6, sesKaynagi: 'EN 16798-1 kat. II 40 (REHVA J 04/2019 Tab.1)', hizKaynagi: HIZ + 'genel ofis, lokanta, AVM' },
  toplanti: { hedef: 35, ana: 7.5, kol: 6, sesKaynagi: 'UFC 3-450-01 2022 Tab.3-1 (NC 30 / 35 dB(A))', hizKaynagi: HIZ + 'özel ofis, kütüphane' },
  derslik: { hedef: 34, ana: 7.5, kol: 6, sesKaynagi: 'EN 16798-1 kat. II 34 (REHVA J 04/2019 Tab.1)', hizKaynagi: HIZ + 'özel ofis, kütüphane' },
  yatak: { hedef: 30, ana: 4, kol: 3, sesKaynagi: 'EN 16798-1 kat. II 30 (REHVA J 04/2019 Tab.1)', hizKaynagi: HIZ + 'konut' },
  lokanta: { hedef: 36, ana: 7.5, kol: 6, sesKaynagi: 'EN 16798-1 kat. II 36, bar ve yemek alanı', hizKaynagi: HIZ + 'genel ofis, lokanta, AVM' },
  konut: { hedef: null, ana: 4, kol: 3, sesKaynagi: null, hizKaynagi: HIZ + 'konut' },
  /* NC 45 → 50 dB(A): UFC 3-450-01 Tab.3-1 satırlarında dB(A) = NC + 5 */
  atolye: { hedef: 50, ana: 8, kol: 7.5, sesKaynagi: 'VA HVAC DM, bakım atölyesi ve merkez depo NC 45 (dB(A) = NC + 5)', hizKaynagi: HIZ + 'endüstri; ana kanalda VA HVAC DM 3.7.1.11 azami 8 m/s' },
  genel: { hedef: null, ana: 7.5, kol: 6, sesKaynagi: null, hizKaynagi: HIZ + 'genel ofis, lokanta, AVM' },
  'ticari-mutfak': { hedef: 45, ana: 9, kol: 9, gres: true, sesKaynagi: 'VA HVAC DM s.6-38, mutfak NC 40 (dB(A) = NC + 5)', hizKaynagi: 'DW/172 2005 (ikincil aktarım), ana gres kanalı 6–9 m/s' },
}

/** Gres kanalı: önerilen ana kanal bandı 6–9 m/s (DW/172 2005, ikincil aktarım); en düşük 2,5 m/s (Seattle Mechanical Code 2021 ve NYC Mechanical Code 2022 §506.3.4). */
export const GRES = { alt: 6, ust: 9, enAz: 2.5 } as const

/** Eşit sürtünme hedefi, Pa/m: CED M06-032; VA HVAC DM Tab.3-3; Bilgili vd. MYO 2005 s.42 (0,6–1,6). */
export const HEDEF_SURTUNME = 0.8

/**
 * Otomatik seçimin çap serisi, mm. 160…630 arası MVZ-42 §1.4 satır 7'deki seridir. Alt uç (100, 125) ve 710, 800 aracın bugünkü listesinden;
 * 900…1250 yuvarlak kanal serisinin devamıdır (belgeden okunmadı, MVZ-42 aynı notu serinin tamamı için düşer).
 */
export const STANDART_CAPLAR: readonly number[] = [100, 125, 160, 200, 250, 280, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250]
