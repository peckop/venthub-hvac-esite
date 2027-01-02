import { KAYNAK } from './kaynak'

/**
 * Otopark kat planı geometrisi (TSR-332; şartname HS3-124, HS3-139; örnek O:390-411, 549-592). Birim metre; x soldan sağa, y yukarıdan aşağı.
 * Saf modül: React, DOM, sözlük yok. Plan ekranda 90° dönse de bu koordinatlar DEĞİŞMEZ (HS3-153).
 */
export type Sekil = 'dik' | 'l'
/** Rampa köşesi: s/g sol/sağ, a/u alt/üst (hesap koordinatında). */
export type RampaKose = 'sa' | 'su' | 'ga' | 'gu'
/** Fanın üflediği yön, derece: 0 sağ, 90 aşağı, 180 sol, 270 yukarı. */
export type Yon = 0 | 90 | 180 | 270

export interface Kat {
  sekil: Sekil
  W: number
  B: number
  /** Yatay kolun eni (yalnız L) */
  k1: number
  /** Dikey kolun eni (yalnız L) */
  k2: number
  H: number
  /** Kolon aralığı; hesaba girmez */
  kolon: number
  rampa: RampaKose
}
export interface Nokta { x: number; y: number }
export interface Fan extends Nokta { yon: Yon }
export interface Saftlar { taze: Nokta; egzoz: Nokta }
export interface Parca extends Nokta { w: number; h: number }

const EPS = 1e-6
/** Fan ve şaft merkezinin duvardan en az uzaklığı, m (örnek O:tasi). */
export const DUVAR_PAYI = 1
const sikistir = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))

/** Kat, bir ya da iki dikdörtgendir; L'de ilk parça yatay kol (tam uzunluk), ikincisi dikey kolun geri kalanıdır, ortak köşe bir kez sayılır. */
export const parcalar = (k: Kat): readonly Parca[] =>
  k.sekil === 'l'
    ? [{ x: 0, y: k.B - k.k1, w: k.W, h: k.k1 }, { x: 0, y: 0, w: k.k2, h: k.B - k.k1 }]
    : [{ x: 0, y: 0, w: k.W, h: k.B }]

export const parcada = (p: Parca, x: number, y: number): boolean => x >= p.x - EPS && x <= p.x + p.w + EPS && y >= p.y - EPS && y <= p.y + p.h + EPS
export const icinde = (k: Kat, x: number, y: number): boolean => parcalar(k).some((p) => parcada(p, x, y))
/** Nokta, dört yanında `m` metre payla katın içinde mi. */
export const paylaIcinde = (k: Kat, x: number, y: number, m: number): boolean =>
  icinde(k, x - m, y - m) && icinde(k, x + m, y - m) && icinde(k, x - m, y + m) && icinde(k, x + m, y + m)
export const parcaSirasi = (k: Kat, n: Nokta): number => Math.max(0, parcalar(k).findIndex((p) => parcada(p, n.x, n.y)))

export const katAlani = (k: Kat): number => parcalar(k).reduce((t, p) => t + p.w * p.h, 0)

/** Köşe: x, y ve dışarı bakan işaretler (duvar kalınlığı bu yöne çizilir). */
export type Kose = readonly [x: number, y: number, dx: -1 | 1, dy: -1 | 1]
export const koseler = ({ sekil, W, B, k1, k2 }: Kat): readonly Kose[] =>
  sekil === 'l'
    ? [[0, 0, -1, -1], [k2, 0, 1, -1], [k2, B - k1, 1, -1], [W, B - k1, 1, -1], [W, B, 1, 1], [0, B, -1, 1]]
    : [[0, 0, -1, -1], [W, 0, 1, -1], [W, B, 1, 1], [0, B, -1, 1]]

/** a noktasından b görünüyor mu: L katta dirsek arkası görünmez (örnekleme, 12 dilim). */
export function gorur(k: Kat, ax: number, ay: number, bx: number, by: number): boolean {
  if (k.sekil !== 'l') return true
  for (let i = 1; i < 12; i++) if (!icinde(k, ax + ((bx - ax) * i) / 12, ay + ((by - ay) * i) / 12)) return false
  return true
}

/** Şaftların başlangıç yeri: karşılıklı duvarlarda (L'de iki kolun ucunda). */
export const varsayilanSaftlar = ({ sekil, W, B, k1, k2 }: Kat): Saftlar =>
  sekil === 'l' ? { taze: { x: k2 / 2, y: 2 }, egzoz: { x: W - 2, y: B - k1 / 2 } } : { taze: { x: 2, y: B / 2 }, egzoz: { x: W - 2, y: B / 2 } }

/** Kat ölçüsü değişince şaft oranını korur; yeni katın dışında kalan şaft başlangıç yerine döner. */
export function saftlariUyarla(s: Saftlar, eski: Kat, yeni: Kat): Saftlar {
  const v = varsayilanSaftlar(yeni)
  const uyar = (n: Nokta, bas: Nokta): Nokta => {
    const y = { x: sikistir((n.x * yeni.W) / eski.W, DUVAR_PAYI, yeni.W - DUVAR_PAYI), y: sikistir((n.y * yeni.B) / eski.B, DUVAR_PAYI, yeni.B - DUVAR_PAYI) }
    return paylaIcinde(yeni, y.x, y.y, DUVAR_PAYI) ? y : bas
  }
  return { taze: uyar(s.taze, v.taze), egzoz: uyar(s.egzoz, v.egzoz) }
}

/** Noktayı hedefe taşır; kat dışına çıkmaz, duvar boyunca kayar. */
export function tasi(k: Kat, n: Nokta, hedefX: number, hedefY: number): Nokta {
  const x = sikistir(hedefX, DUVAR_PAYI, k.W - DUVAR_PAYI), y = sikistir(hedefY, DUVAR_PAYI, k.B - DUVAR_PAYI)
  if (paylaIcinde(k, x, y, DUVAR_PAYI)) return { x, y }
  if (paylaIcinde(k, x, n.y, DUVAR_PAYI)) return { x, y: n.y }
  if (paylaIcinde(k, n.x, y, DUVAR_PAYI)) return { x: n.x, y }
  return { x: n.x, y: n.y }
}

/** Fanın önünde duvara kadar açık mesafe (m), en çok `ust`. */
export function acikMesafe(k: Kat, f: Fan, ust: number): number {
  const [c, s] = yonVektoru(f.yon)
  let d = 0
  while (d + 0.5 <= ust && icinde(k, f.x + c * (d + 0.5), f.y + s * (d + 0.5))) d += 0.5
  return d
}
export const yonVektoru = (yon: Yon): readonly [number, number] => (yon === 0 ? [1, 0] : yon === 90 ? [0, 1] : yon === 180 ? [-1, 0] : [0, -1])

/* ——— Yalnız çizim: rampa, kolon, park yeri (HS3-139). Ölçüler ÖRNEKTİR, hesaba girmez. ——— */
export interface RampaKutusu extends Parca { sag: boolean }
export function rampaKutusu({ sekil, W, B, k1, k2, rampa }: Kat): RampaKutusu {
  const L = sekil === 'l', sag = rampa[0] === 'g', ust = rampa[1] === 'u'
  const en = Math.min(KAYNAK.otRampaEn.deger, (L ? k1 : B) * 0.3), boy = Math.min(KAYNAK.otRampaBoy.deger, (L && !sag && ust ? k2 : W) * 0.4)
  return { x: sag ? W - boy : 0, y: ust ? (L && sag ? B - k1 : 0) : B - en, w: boy, h: en, sag }
}

export function kolonlar(k: Kat): Nokta[] {
  const r = rampaKutusu(k), o: Nokta[] = []
  for (let y = k.kolon; y < k.B - 0.8; y += k.kolon) {
    for (let x = k.kolon; x < k.W - 0.8; x += k.kolon) {
      const rampada = x > r.x - 0.5 && x < r.x + r.w + 0.5 && y > r.y - 0.5 && y < r.y + r.h + 0.5
      if (!rampada && paylaIcinde(k, x, y, 0.8)) o.push({ x, y })
    }
  }
  return o
}

export interface ParkYeri extends Nokta {
  /** Duvardan içeri bakan açı (derece) */
  aci: number
  /** İki yan çizgi: duvardaki uç ve içerideki uç */
  cizgi: readonly (readonly [Nokta, Nokta])[]
  /** Çizimde araç var mı (sabit desen; araç kapasitesiyle ilgisi yok) */
  dolu: boolean
}
/** Duvar boyunca park yerleri; köşe, rampa önü ve çakışan yer boş bırakılır. `rampali` değilse (Jet fan aracı rampa sormaz ve çizmez) rampa önü de kullanılır. */
export function parkYerleri(k: Kat, rampali = true): ParkYeri[] {
  const K = koseler(k), r = rampaKutusu(k), en = KAYNAK.otParkEn.deger, boy = KAYNAK.otParkBoy.deger
  const kutu: Array<readonly [number, number, number, number]> = [], sonuc: ParkYeri[] = []
  K.forEach((a, i) => {
    const b = K[(i + 1) % K.length]
    if (b === undefined) return
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, ix = -uy, iy = ux
    const ad = Math.floor(L / en + EPS), bas = (L - ad * en) / 2
    const q = (al: number, d: number): Nokta => ({ x: a[0] + ux * al + ix * d, y: a[1] + uy * al + iy * d })
    for (let j = 0; j < ad; j++) {
      const s = bas + j * en, m = q(s + en / 2, boy / 2), hx = (Math.abs(ux) * en + Math.abs(ix) * boy) / 2, hy = (Math.abs(uy) * en + Math.abs(iy) * boy) / 2
      const kosede = !icinde(k, m.x - hx, m.y - hy) || !icinde(k, m.x + hx, m.y + hy) || !icinde(k, m.x - hx, m.y + hy) || !icinde(k, m.x + hx, m.y - hy)
      const rampada = rampali && m.x + hx > r.x - 1 && m.x - hx < r.x + r.w + (r.sag ? 0 : 5) && m.x + hx > r.x - (r.sag ? 5 : 0) && m.y + hy > r.y - 0.1 && m.y - hy < r.y + r.h + 0.1
      if (kosede || rampada || kutu.some((p) => Math.abs(p[0] - m.x) < p[2] + hx - 0.01 && Math.abs(p[1] - m.y) < p[3] + hy - 0.01)) continue
      kutu.push([m.x, m.y, hx, hy])
      sonuc.push({ ...m, aci: (Math.atan2(iy, ix) * 180) / Math.PI + 90, cizgi: [[q(s, 0), q(s, boy)], [q(s + en, 0), q(s + en, boy)]], dolu: (j * 7 + i * 3) % 5 < 3 })
    }
  })
  return sonuc
}
