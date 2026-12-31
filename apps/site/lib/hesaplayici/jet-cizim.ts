import type { Fan } from './otopark-geometri'

/**
 * Jet fan aracının ölçekli üst bakış çizimi (TSR-335; şartname HS2-47, HS2-47a, HS2-50). Saf modül: React, DOM, sözlük yok. Birim metre, `px` adlılar piksel.
 * Hesap yapmaz: adet `jetOner()`den gelir, burada yalnız yere dağıtılır. Yatay eksen boydur; hava soldan sağa akar.
 */

/** Çizilen jet fanın boyu, m: VORT JET-A 400 ölçü tablosu, A sütunu 2087 mm (Vortice Industrial Ventilation s.40); öteki modeller 1,23-2,68 m (s.40, 47, 48, 51, 55). Yalnız çizim. */
export const JET_FAN_BOYU = 2.087
/** Fan simgesinin en küçük okunur boyu, px; ölçek küçülünce simge buraya iner, daha büyütülmez. */
export const SIMGE_EN_AZ = 16
/** Çizime en çok bu kadar fan girer: `jetOner()` 200'ü aşan modeli önermez. */
const EN_COK = 200
/** Ortadan tek kesik, boyun en az bu kadarını gösterecekse işe yaramaz: fanların arası kesilir. */
const KISALTMA_ESIGI = 0.85

const tamSayi = (n: number): number => Math.min(EN_COK, Math.max(0, Math.round(n) || 0))
const esit = (L: number, y: number, n: number): Fan[] => Array.from({ length: n }, (_, i): Fan => ({ x: ((i + 0.5) * L) / n, y, yon: 0 }))

/** Otopark: sıra sayısı `ceil(en ÷ yan aralık)`; adet sıralara eşit dağılır (artan fanlar ilk sıralara), her sırada fanlar eşit aralıklıdır. Toplam her zaman `n`dir. */
export function otoparkFanlari(L: number, B: number, n: number, yan: number | null): Fan[] {
  const ad = tamSayi(n)
  if (ad === 0) return []
  const sira = Math.min(ad, yan !== null && yan > 0 ? Math.max(1, Math.ceil(B / yan - 1e-9)) : 1)
  return Array.from({ length: sira }, (_, j) => esit(L, ((j + 0.5) * B) / sira, Math.floor(ad / sira) + (j < ad % sira ? 1 : 0))).flat()
}

/** Aynı sıradaki ve komşu sıradaki en küçük aralık, m; tek fanda sonsuz. */
export function enKucukAralik(fanlar: readonly Fan[]): { seri: number; yan: number } {
  let seri = Infinity, yan = Infinity
  fanlar.forEach((f, i) => {
    const s = fanlar[i + 1]
    if (s === undefined) return
    if (s.y === f.y) seri = Math.min(seri, s.x - f.x)
    else yan = Math.min(yan, s.y - f.y)
  })
  return { seri, yan }
}

/** Fan simgesinin boyu, px: gerçek boy; `SIMGE_EN_AZ`ın altına inmez. Tek istisna, simgelerin üst üste bineceği sıklık: o zaman aralığın dörtte üçüne iner. */
export function simgeBoyu(s: number, aralik: { seri: number; yan: number }): number {
  const sigan = Math.min(0.75 * aralik.seri, 1.6 * aralik.yan) * s
  return Math.max(JET_FAN_BOYU * s, Math.min(SIMGE_EN_AZ, Math.max(4, sigan)))
}

export interface TunelParcasi {
  /** Boydaki aralık, m */
  x0: number
  x1: number
  /** Ekrandaki sol kenar, px (çizim alanının solundan) */
  px: number
}
export interface TunelGorunumu {
  /** px/m; bütün parçalarda ve iki eksende aynı */
  s: number
  /** Birden çok parça varsa araları kesik işaretlidir */
  parcalar: TunelParcasi[]
  /** Çizilen fanlar; `px` ekrandaki yer, `parca` sırası */
  fanlar: Array<{ x: number; px: number; parca: number }>
  gizliBoy: number
  gizliFan: number
  /** Komşu iki fanın gerçek aralığı, m; tek fanda ya da fan yokken null */
  aralik: number | null
  simge: number
}
export interface TunelKabi {
  /** Çizim alanı, px */
  gen: number
  yuk: number
  /** Bir kesiğin genişliği, px */
  kesik: number
  /** Şerit bundan ince kalıyorsa kısaltılır, px */
  esik: number
  /** Kısaltılan şeridin istenen kalınlığı, px */
  hedef: number
}

/**
 * Tünel şeridi: önce bütün boy denenir. Şerit okunmayacak kadar incelirse kısaltılır; kesilen boy çizilmez ama her parça AYNI ölçektedir, en ve fan aralığı gerçektir.
 *  - Çok fan: ortası kesilir, iki uçta en az ikişer fan ve gerçek aralığı görünür; ortada kalan fanların sayısı `gizliFan`dır.
 *  - Az fan (aralık tünelin büyük bölümü kadar): iki uç ve her fanın çevresi çizilir, kesikler fanların arasındadır; bütün fanlar görünür.
 */
export function tunelGorunumu(L: number, B: number, n: number, kap: TunelKabi): TunelGorunumu {
  const ad = tamSayi(n), yerler = esit(L, B / 2, ad).map((f) => f.x), adim = ad > 0 ? L / ad : Infinity
  const kur = (s: number, aralar: ReadonlyArray<readonly [number, number]>): TunelGorunumu => {
    let px = 0
    const parcalar = aralar.map(([x0, x1]): TunelParcasi => { const p = { x0, x1, px }; px += (x1 - x0) * s + kap.kesik; return p })
    const simge = simgeBoyu(s, { seri: adim, yan: Infinity }), pay = aralar.length > 1 ? simge / 2 / s : 0
    const fanlar = yerler.flatMap((x) => { const i = parcalar.findIndex((p) => x >= p.x0 + pay && x <= p.x1 - pay), p = parcalar[i]; return p === undefined ? [] : [{ x, px: p.px + (x - p.x0) * s, parca: i }] })
    return { s, parcalar, fanlar, gizliBoy: Math.max(0, L - parcalar.reduce((t, p) => t + p.x1 - p.x0, 0)), gizliFan: ad - fanlar.length, aralik: ad > 1 ? adim : null, simge }
  }
  const tam = Math.min(kap.gen / L, kap.yuk / B)
  if (B * tam >= kap.esik) return kur(tam, [[0, L]])
  const iste = Math.min(kap.hedef, kap.yuk) / B, ikiGen = kap.gen - kap.kesik, yarim = Math.max(ikiGen / 2 / iste, ad > 0 ? 1.75 * adim : 0)
  if (2 * yarim < KISALTMA_ESIGI * L) return kur(ikiGen / (2 * yarim), [[0, yarim], [L - yarim, L]])
  /* az fan: uçlar 0,6, fan parçaları 1 pay; fan ölçeği parçaya sığacak kadar */
  const birim = (kap.gen - (ad + 1) * kap.kesik) / (ad + 1.2), s = Math.min(iste, birim / (1.8 * JET_FAN_BOYU)), b = birim / s
  return kur(s, [[0, 0.6 * b], ...yerler.map((x) => [x - b / 2, x + b / 2] as const), [L - 0.6 * b, L]])
}

/** Ölçek çubuğu: ekranda en az `enAz` px tutan en küçük 1-2-5 katı, m. */
export function olcekCubugu(s: number, enAz: number): { m: number; px: number } {
  for (let us = 1; us <= 1e6; us *= 10) for (const k of [1, 2, 5]) if (k * us * s >= enAz) return { m: k * us, px: k * us * s }
  return { m: 1, px: s }
}
