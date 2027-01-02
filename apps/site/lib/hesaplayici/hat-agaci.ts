import { MEKAN_TURLERI, MENFEZ_BOYLARI, type MekanTuru } from './hat-veri'
import { capSec, EN_COK_MENFEZ, gresCapSec, kanalDirenci, menfezSec, type MenfezSonucu } from './hat-yontemi'
import { kanalMi, pozitif, type HatSatiri } from './hesap'

/**
 * Kollu kanal hattı (TSR-336; MVZ-42 §1.4): menfezler → kollar → kavşaklar arası ara kanallar → ana kanal → dışarı.
 * Durumda yalnız kullanıcının satırları durur; kol, ara kanal, otomatik çap/boy ve menfez kaybı burada HESAPLANIR. Çıkan `satirlar` KRİTİK YOLDUR
 * (en uzak menfezden dışarıya): `hatHesap` onu toplar, paralel kollar toplanmaz; öteki yollar damperle eşitlenir (`denge`).
 * Bütün kollar aynı boy ve debidedir, bu yüzden en dirençli yol her zaman fana en uzak kavşaktan geçer.
 * Saf modül: sözlüğe, rotaya, ağa ulaşmaz.
 */

/** Hesaplanan satırların kimliği (kullanıcı satırları 1'den başlar). */
export const KOL_KIMLIGI = -1
export const ARA_KIMLIGI = -2
/** Çap seçicisinde "hesaplanan" seçeneği. */
export const CAP_OTO = 'oto'

export interface Yer { x: number; y: number }
export interface OdaKenarlari { a: number; b: number }
/** Oda biçimi sorulmaz: gerçek alanda, eni boyuna 1,4 oranlı dikdörtgen çizilir. Oranın tek yeri burasıdır: iki görünüş de bu kenarları okur. */
export function odaKenarlari(alan: number): OdaKenarlari {
  const a = Math.sqrt(alan * 1.4)
  return { a, b: alan / a }
}

/** Menfezler eşit dağıtılır: tek menfez ortada; fazlası ana kanalın iki yanında iki sıra, her sıra odanın boyuna eşit bölünür. Aralık kuralı DEĞİLDİR (kaynağı yok). */
export function menfezYerleri(n: number, { a, b }: OdaKenarlari): Yer[] {
  if (n <= 1) return [{ x: a / 2, y: b / 2 }]
  const sira = (k: number, y: number): Yer[] => Array.from({ length: k }, (_, i) => ({ x: (a * (i + 0.5)) / k, y }))
  return [...sira(Math.ceil(n / 2), b / 4), ...sira(Math.floor(n / 2), (3 * b) / 4)]
}

export interface AraKanal { x0: number; x1: number; debi: number; cap: number }
export interface HatGirdisi {
  hat: readonly HatSatiri[]
  /** Hat debisi, m³/h */
  Q: number | null
  /** Oda: alan (m²), tavan (m), hacim (m³); bilinmiyorsa null */
  alan: number | null
  tavan: number | null
  V: number | null
  tur: MekanTuru
  /** Kullanıcının verdiği menfez adedi ve boyutu; boşsa hesaplanır */
  menfez: { adet: string; boy: string }
  /** Kol satırında kullanıcının değiştirdiği alanlar (bütün kollara uygulanır) */
  kol: Partial<HatSatiri>
}
export interface HatAgaci {
  /** Kritik yolun satırları, menfezden dışarıya */
  satirlar: HatSatiri[]
  oda: OdaKenarlari
  yerler: Yer[]
  /** Kavşakların odadaki yeri, x (fana en uzaktan yakına) */
  kavsaklar: number[]
  aralar: AraKanal[]
  /** Menfez yoksa (davlumbaz, silinmiş satır, debi yok) null */
  menfez: MenfezSonucu | null
  davlumbaz: boolean
  /** Hesaplanan bütün çaplar standart seriye sığıyor */
  yeter: boolean
  /** Fana en yakın kolun dampere bırakılan payı, Pa (kritik yol − o yol) */
  denge: number
}

/** Oda bilinmiyorken çizilen örnek alan, m². */
export const ORNEK_ALAN = 20
/** Ana kanalın başlangıç boyu, m (HS2-11). */
const ANA_BOY = 10

const elleAdet = (v: string): number | null => {
  const x = pozitif(v)
  return x !== null && Number.isInteger(x) && x <= EN_COK_MENFEZ ? x : null
}

export function hatAgaci({ hat, Q, alan, tavan, V, tur, menfez: elle, kol: elleKol }: HatGirdisi): HatAgaci {
  const T = MEKAN_TURLERI[tur], oda = odaKenarlari(alan ?? ORNEK_ALAN), gres = T.gres === true
  const menfezVar = hat.some((r) => r.tip === 'menfez')
  const bos: HatAgaci = { satirlar: [...hat], oda, yerler: menfezYerleri(1, oda), kavsaklar: [oda.a / 2], aralar: [], menfez: null, davlumbaz: gres && menfezVar, yeter: true, denge: 0 }
  if (Q === null) return bos

  const menfez = !menfezVar || gres ? null : menfezSec({ Q, hedef: T.hedef, V, tavan, elleAdet: elleAdet(elle.adet), elleBoy: MENFEZ_BOYLARI.find((b) => b.id === elle.boy) ?? null })
  const n = menfez?.n ?? 1, kollu = menfez !== null && n > 1
  const yerler = menfezYerleri(n, oda), kavsaklar = [...new Set(yerler.map((p) => Math.round(p.x * 1e6) / 1e6))].sort((x, y) => x - y)
  let yeter = true
  const cap = (debi: number, sinir: number): number => {
    const s = gres ? gresCapSec(debi) : capSec(debi, sinir)
    if (!s.yeter) yeter = false
    return s.cap
  }

  /* Ana hat: tek menfezli hat koldur (örnek 1: tali dönüş sınırı), kollu hatta ana kanal sınırı geçer */
  const anaSinir = kollu ? T.ana : T.kol, odaIci = oda.a - (kavsaklar.at(-1) ?? oda.a / 2)
  const oto = (r: HatSatiri): HatSatiri => ({
    ...r, hizSinir: anaSinir,
    ...(r.oto?.includes('cap') === true && r.tip === 'yuvarlak' ? { cap: String(cap(Q, anaSinir)) } : {}),
    ...(r.oto?.includes('boy') === true ? { boy: String(Math.max(ANA_BOY, Math.ceil(odaIci))) } : {}),
    ...(r.oto?.includes('damper') === true ? { damper: kollu || gres ? '0' : '1' } : {}),
  })

  const ek: HatSatiri[] = []
  const aralar: AraKanal[] = []
  let denge = 0
  if (kollu) {
    const otoKol = elleKol.cap === undefined, { q } = menfez
    ek.push({
      id: KOL_KIMLIGI, tip: 'yuvarlak', boy: String(Math.round((oda.b / 4) * 10) / 10), dirsek: '1', te: '1', damper: '1', gc: '0', ...elleKol,
      cap: elleKol.cap ?? String(cap(q, T.kol)), ...(otoKol ? { oto: ['cap'] as const } : {}), parca: 'kol', debi: q, hizSinir: T.kol, adet: n,
    })
    let toplanan = 0, hiz = 0
    kavsaklar.forEach((x, i) => {
      toplanan += yerler.filter((p) => Math.abs(p.x - x) < 1e-5).length * q
      const x1 = kavsaklar[i + 1]
      if (x1 === undefined) return
      const c = cap(toplanan, T.ana), k = kanalDirenci(toplanan, c)
      aralar.push({ x0: x, x1, debi: toplanan, cap: c })
      denge += k.R * (x1 - x)
      hiz = Math.max(hiz, k.hiz)
    })
    const ilk = aralar[0], son = aralar.at(-1)
    if (ilk && son) {
      ek.push({
        id: ARA_KIMLIGI, tip: 'yuvarlak', parca: 'ara', cap: ilk.cap === son.cap ? String(ilk.cap) : `${ilk.cap}–${son.cap}`, boy: String(Math.round((son.x1 - ilk.x0) * 10) / 10),
        pa: denge, hiz, hizSinir: T.ana, adet: aralar.length,
      })
    }
  }

  let eklendi = false
  const satirlar = hat.flatMap((r): HatSatiri[] => {
    if (kanalMi(r)) return [oto(r)]
    if (r.tip !== 'menfez') return [r]
    if (gres) return [{ ...r, tip: 'davlumbaz' }]
    const m: HatSatiri = menfez === null ? r : { ...r, pa: menfez.dp, adet: n }
    if (eklendi) return [m]
    eklendi = true
    return [m, ...ek]
  })
  return { satirlar, oda, yerler, kavsaklar, aralar, menfez, davlumbaz: gres && menfezVar, yeter, denge }
}

/** Ana hattın ilk kanal satırı (kol ve ara kanal değil): fan bu kanala bağlanır. */
export const anaKanal = (hat: readonly HatSatiri[]): HatSatiri | undefined => hat.find((r) => kanalMi(r) && r.parca === undefined)
