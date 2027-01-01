import type { Ihtiyac } from '@/lib/hesaplayici/fan-secim'
import type { FanCikis, FanTipi } from '@/lib/hesaplayici/fan-tipler'
import { anaKanal, odaKenarlari, type HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import type { MekanTuru } from '@/lib/hesaplayici/hat-veri'
import { pozitif, type HatSatiri } from '@/lib/hesaplayici/hesap'
import type { Esya } from './hesapla-sahne-esya'
import { kameraAdayli, type Kamera, type KameraAday, type Kap, type Nokta3 } from './hesapla-sahne-olcu'

/**
 * Oda için fan: iki görünüşün ORTAK çizim verisi (OPS-1016). Hesap burada YOKTUR: `hatCoz` sonucunu (oda, menfez, kol, ara ve ana kanal) metreye çevirir.
 * 3 boyutlu (`hesapla-sahne-fan.tsx`) ve üstten ölçekli (`hesapla-sahne-oda.tsx`) görünüş yalnız bunu okur, bu yüzden sayıları ayrışamaz.
 * Kanalın bina dışında kalan boyu, tavan arası, fan ve eşya ölçüleri çizim içindir; hesaba girmez. Saf modül: React, DOM, sözlük yok.
 * x genişlik, y derinlik, z yükseklik; menfezin `y`si üstten görünüşte yukarıdan aşağıdır (`hatAgaci` ile aynı), 3 boyutluda derinlik `b − y`dir.
 */
export interface CizimMenfez { x: number; y: number; en: number; boy: number; capMm: number; o: number; yazi: string }
export interface CizimAra { x0: number; x1: number; capMm: number; o: number; yazi: string }
export interface OdaVeri {
  a: number
  b: number
  h: number
  /** Kullanıcının verdiği tavan, m; bilinmiyorsa null (ölçü çizgisi yazılmaz) */
  tavan: number | null
  /** Kanalla ve duvardan çıkışın görünürlüğü (0-1); debi yoksa ikisi de 0 */
  kanalO: number
  duvarO: number
  /** Ana kanal: görünürlük, genişlik ve yükseklik (mm); yuvarlakta ikisi de çaptır */
  anaO: number
  anaEnMm: number
  anaBoyMm: number
  anaDik: boolean
  anaYazi: string
  /** Ana kanalın başladığı kavşak */
  anaX: number
  dis: number
  bosluk: number
  men: CizimMenfez[]
  ara: CizimAra[]
  kollu: boolean
  kolDamper: boolean
  davlumbaz: { en: number; boy: number } | null
  fanTip: FanTipi | null
  esya: Esya
  kanalSure: number
  odaSure: number
  donSure: number
}
/** Çizilen hâl: oda verisi ve 3 boyutlu bakışın kamerası. */
export interface CizimVerisi extends OdaVeri { kam: KameraAday }

export interface OdaVeriGirdisi {
  I: Ihtiyac
  agac: HatAgaci | null
  hat: readonly HatSatiri[]
  cikis: FanCikis
  /** Alan ve tavan soruluyor mu (hava değişimi yöntemi); değilse oda örnek ölçüdedir */
  olculu: boolean
  esya: string | null
  kullanim: MekanTuru
  fanTip: FanTipi | null
  /** Ana kanalın hızı, m/s */
  hiz: number | null
}

/** Ölçü bilinmiyorken çizilen örnek oda: alan m² (`hat-agaci.ts` ile aynı), tavan m. */
const ORNEK = { alan: 20, tavan: 2.7 } as const
/** Davlumbazın çizildiği örnek ölçü, m. */
const DAVLUMBAZ = { en: 2, boy: 1.2 } as const
/** Elle yazılan dikdörtgen kanalın çizilen en büyük kenarı, mm: aşırı değer çizimi bozmasın; yazıda gerçek ölçü durur. */
const KENAR_ENFAZLA = 3000
const ESYALAR: readonly string[] = ['banyo', 'mutfak', 'oda', 'ev', 'depo']

export const kis = (x: number, a: number, b: number): number => (Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : a)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

const esyaSec = (esya: string | null, kullanim: MekanTuru, davlumbaz: boolean): Esya =>
  davlumbaz || kullanim === 'ticari-mutfak' ? 'ticari' : kullanim === 'lokanta' ? 'salon' : esya !== null && ESYALAR.includes(esya) ? (esya as Esya) : null

export function odaVerisi({ I, agac, hat, cikis, olculu, esya, kullanim, fanTip, hiz }: OdaVeriGirdisi): OdaVeri {
  const { a, b } = agac?.oda ?? odaKenarlari((olculu ? I.a : null) ?? ORNEK.alan), tavan = olculu ? I.h : null, h = Math.max(1, tavan ?? ORNEK.tavan)
  const akar = I.HQ !== null, kan = anaKanal(hat), dik = kan !== undefined && kan.tip !== 'yuvarlak'
  const mm = (v: string | undefined): number => Math.min(KENAR_ENFAZLA, pozitif(v) ?? 0)
  const anaEnMm = kan ? mm(dik ? kan.a : kan.cap) : 0, anaBoyMm = kan ? mm(dik ? kan.b : kan.cap) : 0
  const kol = agac?.satirlar.find((r) => r.parca === 'kol'), kolMm = kol ? mm(kol.cap) : null, kanal = akar && cikis === 'kanal' && agac !== null
  const m = agac?.menfez?.boy, debi = I.HQ ?? 0
  return {
    a, b, h, tavan, kanalO: kanal ? 1 : 0, duvarO: akar && cikis === 'duvar' ? 1 : 0,
    anaO: kan ? 1 : 0, anaEnMm, anaBoyMm, anaDik: dik, anaYazi: !kan || anaEnMm === 0 ? '' : dik ? `${kan.a ?? ''}×${kan.b ?? ''}` : 'Ø' + (kan.cap ?? ''),
    anaX: agac?.kavsaklar.at(-1) ?? a / 2, dis: Math.max(1.1, 0.14 * a), bosluk: Math.max(0.68, anaBoyMm / 1000 + 0.5),
    men: kanal ? agac.yerler.map((p) => ({ x: p.x, y: p.y, en: (m?.en ?? 0) / 1000, boy: (m?.boy ?? 0) / 1000, capMm: kolMm ?? anaEnMm, o: 1, yazi: kolMm ? 'Ø' + kolMm : '' })) : [],
    ara: kanal ? agac.aralar.map((k) => ({ x0: k.x0, x1: k.x1, capMm: k.cap, o: 1, yazi: 'Ø' + k.cap })) : [],
    kollu: kanal && kol !== undefined, kolDamper: (pozitif(kol?.damper) ?? 0) > 0,
    davlumbaz: kanal && agac.davlumbaz ? { en: Math.min(DAVLUMBAZ.en, a * 0.5), boy: Math.min(DAVLUMBAZ.boy, b * 0.5) } : null,
    fanTip, esya: esyaSec(esya, kullanim, agac?.davlumbaz === true),
    kanalSure: kis(1.2 / Math.max(0.5, hiz ?? 0.5), 0.12, 1.6), odaSure: kis(7 / (debi / (I.V ?? a * b * h)), 0.6, 6), donSure: kis(260 / debi, 0.35, 2.5),
  }
}

/** Görünüş değişince ve girdi değişince akan sayılar; ötekiler yeni değeriyle yazılır. */
const AKAN = ['a', 'b', 'h', 'kanalO', 'duvarO', 'anaO', 'anaEnMm', 'anaBoyMm', 'anaX', 'dis', 'bosluk'] as const

/** İki çizim verisi arasında t ∈ [0,1]: sayılar akar; fazla menfez ve kanal kendi yerinde belirir ya da söner. Yazılar hep yeni hesabındır. */
export function araVeri(p: CizimVerisi, n: CizimVerisi, t: number): CizimVerisi {
  if (t >= 1) return n
  const o: CizimVerisi = { ...n, kam: { D: lerp(p.kam.D, n.kam.D, t), ze: lerp(p.kam.ze, n.kam.ze, t), xe: lerp(p.kam.xe, n.kam.xe, t) } }
  for (const k of AKAN) o[k] = lerp(p[k], n[k], t)
  o.men = ikiListe(p.men, n.men, (x, y) => ({ x: lerp(x.x, y.x, t), y: lerp(x.y, y.y, t), en: lerp(x.en, y.en, t), boy: lerp(x.boy, y.boy, t), capMm: lerp(x.capMm, y.capMm, t), o: lerp(x.o, y.o, t), yazi: y.yazi }))
  o.ara = ikiListe(p.ara, n.ara, (x, y) => ({ x0: lerp(x.x0, y.x0, t), x1: lerp(x.x1, y.x1, t), capMm: lerp(x.capMm, y.capMm, t), o: lerp(x.o, y.o, t), yazi: y.yazi }))
  return o
}
function ikiListe<K extends { o: number; yazi: string }>(p: readonly K[], n: readonly K[], ara: (x: K, y: K) => K): K[] {
  return Array.from({ length: Math.max(p.length, n.length) }, (_, i) => {
    const x = p[i], y = n[i]
    if (x && y) return ara(x, y)
    if (y) return ara({ ...y, o: 0 }, y)
    return x ? ara(x, { ...x, o: 0, yazi: '' }) : null
  }).filter((k): k is K => k !== null)
}

/* —— 3 boyutlu bakış —— */

/** Büyük odada kamera uzaklığı ve kesit kalınlığı odayla büyür. */
export const olcekBuyuk = (v: Pick<OdaVeri, 'a' | 'b'>): number => Math.max(0.5, Math.max(v.a, v.b * 1.2) / 5.3)
export const catiZ = (v: Pick<OdaVeri, 'h' | 'bosluk'>): number => v.h + 0.04 + v.bosluk + 0.2
export const kesitEt = (v: Pick<OdaVeri, 'a' | 'b'>): number => Math.min(Math.max(0.12, v.a * 0.06), 0.2 * kis(olcekBuyuk(v) * 0.6, 0.6, 4))
/** Kamerayı sığdırmak için görünür noktalar: kesit, ölçü çizgisi, dışarıdaki uç. */
export function sinirNoktalari(v: OdaVeri): Nokta3[] {
  const { a, b } = v, e = kesitEt(v), zr = catiZ(v)
  return [[-e * 2.6, 0, 0], [a + e, 0, -e], [-e, 0, zr], [a + e, 0, zr], [-e, b + e, zr], [a + e, b + e, zr], [0, b, 0], [a + v.dis + 0.3 * olcekBuyuk(v), b / 2, v.h]]
}
/** Çizimin kabı: üstte iki özet satırı, altta oda ölçüsü satırı boş kalır. */
export const kap3b = (W: number, H: number, dar: boolean): Kap => (dar ? { kx0: 14, kx1: W - 8, ky0: 50, ky1: H - 26 } : { kx0: 20, kx1: W - 16, ky0: 54, ky1: H - 30 })

/** Bu büyüklükten geniş oda, telefonun kare kabında ince bir şerit kalır: göz yükselir ve dışarıdaki uç kısalır. */
const BUYUK_ODA = 2
/** Hedef hâl: kabı en çok dolduran bakışı seçer; adaylar odanın boyuyla ölçeklenir. */
export function cizimHedefi(veri: OdaVeri, W: number, H: number, dar: boolean): CizimVerisi {
  const g = olcekBuyuk(veri), zr = catiZ(veri), yukari = dar && g > BUYUK_ODA
  const v = yukari ? { ...veri, dis: Math.max(1.1, 0.09 * veri.a) } : veri
  const adaylar: KameraAday[] = []
  for (const D of [2.4, 2.8, 3.4, 4.2]) for (const zk of [0.5, 1, 1.6, 2.3, 3, ...(yukari ? [3.8, 4.6] : [])]) for (const fr of [0.35, 0.45, 0.55, 0.7]) adaylar.push({ D: D * g, ze: zr + zk * g, xe: v.a * fr })
  const { D, ze, xe } = kameraAdayli(sinirNoktalari(v), adaylar, kap3b(W, H, dar)).kamera
  return { ...v, kam: { D, ze, xe } }
}
/** `p` 0 → 3/4 bakış, 1 → üstten görünüşe yaklaşan bakış (görünüş değişirken kamera yükselir). */
export function kameraKur(v: CizimVerisi, W: number, H: number, dar: boolean, p: number): Kamera {
  const uD = 6 * v.b + v.kam.D
  const aday = { D: v.kam.D * Math.pow(uD / v.kam.D, p), ze: lerp(v.kam.ze, Math.max(v.kam.ze, v.b + uD), p * p), xe: lerp(v.kam.xe, v.a / 2, p) }
  return kameraAdayli(sinirNoktalari(v), [aday], kap3b(W, H, dar)).kamera
}

/* —— Geçiş —— */

/** Girdi değişince ve görünüş değişince geçiş süresi, ms. */
export const SURE = { veri: 600, gorunus: 780 } as const
export const yumusat = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Kamera yolun ilk bölümünde yükselir; üstten görünüş son bölümde onun yerine belirir. Dönen: üstten görünüşün görünürlüğü. */
export const ustOpakligi = (g: number): number => kis((g - 0.5) / 0.35, 0, 1)
export const kameraYolu = (g: number): number => kis(g / 0.85, 0, 1)
