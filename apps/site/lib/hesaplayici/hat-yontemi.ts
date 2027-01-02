import { kanalKaybi } from '@/components/ds/data/basinc'
import { GRES, HEDEF_SURTUNME, MENFEZ_BOYLARI, SES_PAYI, STANDART_CAPLAR, TEK_MENFEZ_LW, type MenfezBoyu } from './hat-veri'

/**
 * Emiş menfezi ve kanal çapı seçimi (TSR-336; yöntem MVZ-42 §1.1 ve §1.4). Saf modül: sözlüğe, rotaya, ağa ulaşmaz; formülün tek kopyası
 * `components/ds/data/basinc.ts`tedir. Tablolar ve kaynakları `hat-veri.ts`te.
 */

/* ——— Kanal çapı (§1.4) ——— */
/** Yuvarlak kanalda hız (m/s) ve metre başına kayıp (Pa/m). */
export const kanalDirenci = (debi: number, cap: number): { hiz: number; R: number } => {
  const k = kanalKaybi({ debi, cap, surtunme: 'altshul' })
  return { hiz: k.hiz, R: k.R }
}

/** Hedef sürtünmeyi tam veren çap, mm (yuvarlanmamış). Kayıp çap büyüdükçe azalır: ikiye bölme. */
export function gerekenCap(debi: number, hedef = HEDEF_SURTUNME): number {
  let alt = 20, ust = 20_000
  for (let i = 0; i < 60; i++) {
    const o = (alt + ust) / 2
    if (kanalDirenci(debi, o).R > hedef) alt = o
    else ust = o
  }
  return ust
}

/** `yeter: false`: serinin en büyük çapı da yetmiyor (dikdörtgen kanal ya da birden çok hat gerekir); çağıran bunu yazar. */
export interface CapSecimi { cap: number; yeter: boolean }
const EN_BUYUK = Math.max(...STANDART_CAPLAR)

/** Eşit sürtünme: gereken çap standarda yukarı yuvarlanır; hız mekânın sınırını aşıyorsa çap büyür. */
export function capSec(debi: number, hizSiniri: number): CapSecimi {
  const g = gerekenCap(debi)
  const cap = STANDART_CAPLAR.find((c) => c >= g && kanalDirenci(debi, c).hiz <= hizSiniri)
  return { cap: cap ?? EN_BUYUK, yeter: cap !== undefined }
}

/** Gres kanalı (§1.6): bandın alt ucunun (6 m/s) altına inmeyen en büyük çap; en küçük çap bile yavaşsa en küçük çap. */
export function gresCapSec(debi: number): CapSecimi {
  const cap = STANDART_CAPLAR.filter((c) => kanalDirenci(debi, c).hiz >= GRES.alt).at(-1) ?? Math.min(...STANDART_CAPLAR)
  return { cap, yeter: kanalDirenci(debi, cap).hiz <= GRES.ust }
}

/* ——— Emiş menfezi (§1.1) ——— */
/** Menfez başına debide basınç kaybı ve ses gücü: noktalar arası doğrusal; tablonun altında Δp ∝ q² ve ΔLW = 70·lg(q oranı). Tablonun üst ucunu aşan debide null. */
export function menfezNoktasi(boy: MenfezBoyu, q: number): { dp: number; lw: number } | null {
  const son = boy.noktalar.at(-1)
  return son === undefined || q > son.q ? null : noktaHesabi(boy, q)
}

function noktaHesabi(boy: MenfezBoyu, q: number): { dp: number; lw: number } {
  const N = boy.noktalar
  const oranla = (x: { q: number; dp: number; lw: number }): { dp: number; lw: number } => ({ dp: x.dp * (q / x.q) ** 2, lw: x.lw + 70 * Math.log10(q / x.q) })
  const i = N.findIndex((x) => x.q >= q), b = N[i], a = N[i - 1]
  if (b === undefined) { const son = N.at(-1); return son === undefined ? { dp: 0, lw: 0 } : oranla(son) }
  if (a === undefined) return oranla(b)
  const t = (q - a.q) / (b.q - a.q)
  return { dp: a.dp + t * (b.dp - a.dp), lw: a.lw + t * (b.lw - a.lw) }
}

/** Oturan kişinin baş hizası, m (§3: 4 m tavanda uzaklık 2,8 m, 2,7 m tavanda 1,5 m). */
const BAS_HIZASI = 1.2
/** Yankı süresi varsayımı, s. Yansıyan alanda sonucu etkilemez (LAeq,nT 0,5 s'ye normalize edilir). */
const YANKI = 0.5
/** Odada menfezin altındaki ses, dB(A), 0,5 s yankı süresine normalize: bir menfezin doğrudan alanı + bütün menfezlerin yansıyan alanı (§1.1 satır 7). Fan ve kanal sesi YOKTUR. */
export function odaSesi({ lw, n, V, tavan, yanki = YANKI }: { lw: number; n: number; V: number; tavan: number; yanki?: number | undefined }): number {
  const r = Math.max(0.5, tavan - BAS_HIZASI), A = (0.163 * V) / yanki, guc = 10 ** (lw / 10)
  return 10 * Math.log10((guc * 2) / (4 * Math.PI * r * r) + (n * guc * 4) / A) - 10 * Math.log10(yanki / 0.5)
}

export interface MenfezGirdisi {
  Q: number
  /** Odada ses hedefi, dB(A); yoksa null */
  hedef: number | null
  /** Oda hacmi (m³) ve tavan (m); bilinmiyorsa null: oda sesi hesaplanmaz */
  V: number | null
  tavan: number | null
  yanki?: number
}
export interface MenfezSonucu {
  n: number
  boy: MenfezBoyu
  /** Menfez başına debi, m³/h */
  q: number
  /** Serbest alan hızı, m/s */
  vk: number
  dp: number
  lw: number
  /** Odada menfez sesi, dB(A) (fan hariç); oda bilinmiyorsa null */
  oda: number | null
  /** Tablonun içinde ve ses sınırlarının altında */
  uygun: boolean
}

/** Verilen adet ve boyutun sonucu; tablo dışında ya da sesli olsa da hesaplanır (`uygun: false`). */
export function menfezDegerlendir({ Q, hedef, V, tavan, yanki, n, boy }: MenfezGirdisi & { n: number; boy: MenfezBoyu }): MenfezSonucu {
  const q = Q / n, icinde = menfezNoktasi(boy, q), { dp, lw } = icinde ?? noktaHesabi(boy, q)
  const oda = V !== null && tavan !== null ? odaSesi({ lw, n, V, tavan, yanki }) : null
  /* TN52 Tab.2.14 yalnız 35 dB(A) oda içindir: daha sıkı hedefte sınır aynı farkla iner, daha gevşek hedefte gevşetilmez. */
  const sinir = TEK_MENFEZ_LW + Math.min(0, (hedef ?? TEK_MENFEZ_LW) - TEK_MENFEZ_LW) - 10 * Math.log10(n)
  const uygun = icinde !== null && lw <= sinir && (oda === null || hedef === null || oda <= hedef - SES_PAYI)
  return { n, boy, q, vk: q / (3600 * boy.ak), dp, lw, oda, uygun }
}

/** Bir hatta aranan en çok menfez: bundan çoğu tek hatla çözülmez (`uygun: false` döner). */
export const EN_COK_MENFEZ = 40
/** Bir menfezden başlar; tutmazsa önce boyut büyür, sonra adet artar (§1.1 satır 2 ve 11). Kullanıcının verdiği adet ve boyut sabit kalır, yalnız öteki aranır. */
export function menfezSec({ elleAdet, elleBoy, ...g }: MenfezGirdisi & { elleAdet?: number | null; elleBoy?: MenfezBoyu | null }): MenfezSonucu {
  const boylar = elleBoy ? [elleBoy] : MENFEZ_BOYLARI, son = elleAdet ?? EN_COK_MENFEZ
  for (let n = elleAdet ?? 1; n <= son; n++) {
    for (const boy of boylar) {
      const s = menfezDegerlendir({ ...g, n, boy })
      if (s.uygun) return s
    }
  }
  return menfezDegerlendir({ ...g, n: son, boy: boylar.at(-1) ?? MENFEZ_BOYLARI[0] })
}
