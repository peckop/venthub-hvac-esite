import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { kanalMi, n, sy } from '@/lib/hesaplayici/fan-secim'
import type { FanTipi } from '@/lib/hesaplayici/fan-tipler'

/**
 * Hesapla aracı derinlikli kesit: hat satırlarından kanal yolu (metre uzayında). TSR-326; şartname HS2-42, HS2-43.
 * Durum makinesi önceki yan kesitle AYNI: toplam dirsek ≥1 yükselen kanal, ≥2 ve çift ya da çatı fanı çatıdan çıkış, kalan çiftlerin yarısı kıvrım.
 * Saf: React, DOM, sözlük yok. x genişlik, y derinlik, z yükseklik; hat tavan arasında x boyunca uzanır.
 */

const kis = (x: number, a: number, b: number): number => (Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : a)
/** Adresten gelen boy ve dirsek: sonlu üst sınır (güvenlik, TSR-326); NaN, Infinity, negatif sıfıra düşer. */
export const BOY_ENFAZLA = 1000
export const DIRSEK_ENFAZLA = 50
const sinirli = (v: number): number => (Number.isFinite(v) ? v : 0)
export const hatGuvenli = (hat: readonly HatSatiri[]): HatSatiri[] => hat.map((r) => (kanalMi(r) ? { ...r, boy: String(Math.min(sinirli(sy(r.boy)), BOY_ENFAZLA)), dirsek: String(Math.min(sinirli(sy(r.dirsek)), DIRSEK_ENFAZLA)) } : r))

export type XZ = readonly [number, number]

export interface HatHucre {
  r?: HatSatiri
  /** `hat` içindeki sıra */
  i?: number
  kanal: boolean
  fan: boolean
  x0: number
  x1: number
  /** Parçanın (x, z) yolu; kıvrım içerir */
  yol: XZ[]
  /** Kanal yüksekliği (z) ve genişliği (y), m; eleman ve fanda 0 */
  kal: number
  gen: number
  dik: boolean
  boy: number
  dirsek: number
}

export interface HatPlani {
  riser: boolean
  roof: boolean
  jog: number
  /** Menfez ve panjur satırı var mı (silinmişse plaka ve panjur çizilmez) */
  bas: boolean
  son: boolean
  xm: number
  xr: number
  /** Hattın başladığı ve bittiği x */
  xA: number
  xE: number
  /** Yatay hattın başlangıç z'si ve cell sonunda z */
  z0: number
  zSon: number
  yd: number
  zd: number
  zc0: number
  zr: number
  hucre: HatHucre[]
  /** Yükselen ve çıkış dikmesi (x, z) */
  basYol: XZ[]
  sonYol: XZ[]
  /** En kalın kanalın kalınlığı, m */
  maxKal: number
  /** Toplam kanal boyu çizilen aralığı aşıyorsa en uzun yatay parçanın sırası (kesinti işareti), yoksa -1 */
  kesinti: number
}

/** Kanal satırının çizilen ölçüsü: yuvarlak çap ya da a×b (mm → m, 0,10-0,80/1,00 kıskaçlı). */
export function kanalOlcusu(r: HatSatiri): { kal: number; gen: number; dik: boolean } {
  if (r.tip === 'yuvarlak') {
    const c = kis((n(r.cap) ?? 200) / 1000, 0.1, 0.8)
    return { kal: c, gen: c, dik: false }
  }
  return { kal: kis((n(r.b) ?? 200) / 1000, 0.1, 1), gen: kis((n(r.a) ?? 300) / 1000, 0.1, 1), dik: true }
}

interface Girdi { hat: readonly HatSatiri[]; cikis: 'kanal' | 'duvar'; tip: FanTipi | null; a: number; b: number; h: number }

export function hatPlani({ hat: hamHat, cikis, tip, a, b, h }: Girdi): HatPlani {
  const hat = hatGuvenli(hamHat)
  const duvar = cikis === 'duvar'
  const top = hat.reduce((t, r) => t + (kanalMi(r) ? sy(r.dirsek) : 0), 0)
  const riser = !duvar && top >= 1
  const roof = !duvar && (tip === 'cati' || (top >= 2 && top % 2 === 0))
  const jog = Math.max(0, Math.floor((top - (riser ? 1 : 0) - (roof ? 1 : 0)) / 2))
  const bas = hat.length > 0 && hat[0]?.tip === 'menfez', son = hat.length > 1 && hat[hat.length - 1]?.tip === 'panjur'
  const taslak: Array<{ r?: HatSatiri; i?: number; kanal: boolean; fan: boolean }> = []
  hat.forEach((r, i) => {
    if ((i === 0 && bas) || (i === hat.length - 1 && son)) return
    taslak.push({ r, i, kanal: kanalMi(r), fan: false })
  })
  if (tip !== 'cati' && tip !== 'duvar') taslak.push({ kanal: false, fan: true })
  const olculer = taslak.map((c) => (c.kanal && c.r ? kanalOlcusu(c.r) : { kal: 0, gen: 0, dik: false }))
  const maxKal = olculer.reduce((m, o) => Math.max(m, o.kal), 0) || 0.2
  const bosluk = Math.max(0.68, maxKal + 0.5)
  const zc0 = h + 0.04, zd = zc0 + bosluk / 2, zr = zc0 + bosluk + 0.2
  const yd = b * 0.55, xm = a * 0.29, xr = a * 0.87
  const xA = riser ? xm : a
  const z0 = riser ? zd : h * 0.78
  const xE = roof ? xr : a + (riser ? 1.1 : 2.4)
  const xs0 = xA + (riser ? 0.2 : 0), xs1 = xE - (roof ? 0.2 : 0)
  const span = Math.max(0.5, xs1 - xs0)
  const nS = taslak.filter((c) => !c.kanal).length, nK = taslak.length - nS
  const sabit = Math.min(0.7, span / (taslak.length + 1))
  const boyOf = (r?: HatSatiri): number => (r ? Math.max(1, sy(r.boy)) : 0)
  const bT = taslak.reduce((t, c) => t + (c.kanal ? boyOf(c.r) : 0), 0) || 1
  const esnek = Math.max(0, span - nS * sabit), enAz = Math.min(0.8, esnek / Math.max(1, nK)), kalan = esnek - enAz * nK
  const dT = taslak.reduce((t, c) => t + (c.kanal && c.r ? sy(c.r.dirsek) : 0), 0) || 1
  const sonKanal = taslak.map((c) => c.kanal).lastIndexOf(true)
  const jA = Math.max(0, Math.min(0.28, (bosluk - maxKal) / 2 - 0.04))
  let x = xs0, z = z0, yon = 1, jK = Math.min(jog, 6)
  const hucre: HatHucre[] = taslak.map((c, ci) => {
    const o = olculer[ci] ?? { kal: 0, gen: 0, dik: false }
    const boy = c.kanal ? boyOf(c.r) : 0
    const w = c.kanal ? enAz + (kalan * boy) / bT : sabit
    const yol: XZ[] = [[x, z]]
    if (c.kanal && c.r) {
      const dr = sy(c.r.dirsek)
      const nj = ci === sonKanal ? jK : Math.min(jK, Math.round((jog * dr) / dT))
      jK -= nj
      for (let j = 1; j <= nj; j++) {
        const xj = x + (w * j) / (nj + 1)
        yol.push([xj, z])
        z += yon * jA; yon = -yon
        yol.push([xj, z])
      }
    }
    yol.push([x + w, z])
    const hc: HatHucre = { r: c.r, i: c.i, kanal: c.kanal, fan: c.fan, x0: x, x1: x + w, yol, kal: o.kal, gen: o.gen, dik: o.dik, boy, dirsek: c.kanal && c.r ? sy(c.r.dirsek) : 0 }
    x += w
    return hc
  })
  const basYol: XZ[] = riser ? [[xm, h], [xm, z0]] : []
  const sonYol: XZ[] = roof ? [[xE, z], [xE, zr + 0.3]] : []
  const toplamBoy = hucre.reduce((t, c) => t + c.boy, 0)
  let kesinti = -1
  if (toplamBoy > span * 1.25) {
    let en = -1
    hucre.forEach((c, i) => { if (c.kanal && c.boy > en) { en = c.boy; kesinti = i } })
  }
  return { riser, roof, jog, bas, son, xm, xr, xA, xE, z0, zSon: z, yd, zd, zc0, zr, hucre, basYol, sonYol, maxKal, kesinti }
}
