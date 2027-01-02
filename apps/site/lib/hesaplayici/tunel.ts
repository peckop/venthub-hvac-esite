import { KAYNAK, type KaynakAnahtar } from './kaynak'

/**
 * Tünelde yangın dumanı (TSR-340; yöntem MVZ-44 §4). Saf modül. Gereken hız (kritik hız) yangın gücünden ve tünel yüksekliğinden hesaplanır; sabit hız yoktur.
 *  - Ana değer: Li, Lei ve Ingason 2010 (Haddad vd. 2019 derlemesi denk. 12; özgün makale okunmadı). Toplam yangın gücüyle.
 *  - Yan değer: Kennedy (NFPA 502 eki, yalnız öneri), K1 yangın gücüne göre 2017 tablosundan, konvektif güçle; eğim katsayısı 1 (düz tünel).
 * İtki dengesi PIARC 05.16.B-2006 Ek 12.3 s.259: n·Δp_jet = Δp_tünel + Δp_yangın + Δp_meteoroloji. Araç ve baca terimleri hesapta YOKTUR.
 */
const k = (a: KaynakAnahtar): number => KAYNAK[a].deger ?? Number.NaN
const G = 9.81

/** `kayipVarsayim`: PIARC bu güç için değer vermez, bir üst noktanın değeri alınır (ara değer üretilmez). */
export interface YanginGucu { MW: number; K1: number; kayip: number; kayipVarsayim: boolean }
/**
 * Seçilebilen yangın güçleri: Kennedy K1 tablosunun (2017) dört basamağı; <10 MW basamağı raporun 5 MW örneğiyle, >100 MW basamağı PIARC'ın 200 MW noktasıyla temsil edilir.
 * Yangın kaybı PIARC s.269 aralığının güvenli ucudur: 30 MW 10–20 Pa → 20, 200 MW 40–100 Pa → 100.
 */
export const YANGIN_GUCLERI: readonly YanginGucu[] = [
  { MW: 5, K1: 0.87, kayip: 20, kayipVarsayim: true },
  { MW: 30, K1: 0.74, kayip: 20, kayipVarsayim: false },
  { MW: 50, K1: 0.68, kayip: 100, kayipVarsayim: true },
  { MW: 200, K1: 0.606, kayip: 100, kayipVarsayim: false },
]
export const yanginGucuBul = (v: unknown): YanginGucu | null => YANGIN_GUCLERI.find((g) => String(g.MW) === String(v)) ?? null

/** ρ·c_p, J/(m³·K) */
const isiSigasi = (): number => k('rho') * k('jfHavaIsi')

/** Li 2010 kritik hızı, m/s: V* = 0,81·Q*^(1/3) (Q* ≤ 0,15), üstünde 0,43; V = V*·√(g·H). */
export function kritikHizLi(MW: number, H: number): number {
  const Q = (MW * 1e6) / (isiSigasi() * k('jfOrtamT') * Math.sqrt(G) * H ** 2.5)
  return (Q <= 0.15 ? 0.81 * Math.cbrt(Q) : 0.43) * Math.sqrt(G * H)
}

/** Kennedy kritik hızı, m/s: V = K1·(g·H·Q/(ρ·c_p·A·T_f))^(1/3), T_f = Q/(ρ·c_p·A·V) + T; Q konvektif. V iki yanda olduğu için yinelemeyle çözülür (her adımda fark en az üçte bire iner). */
export function kritikHizKennedy(MW: number, H: number, A: number, K1: number): number {
  const Q = MW * 1e6 * k('jfKonvektif'), c = isiSigasi() * A
  let V = 1
  for (let i = 0; i < 60; i++) V = K1 * Math.cbrt((G * H * Q) / (c * (Q / (c * V) + k('jfOrtamT'))))
  return V
}

export interface TunelKaybi { tunel: number; yangin: number; karsi: number; toplam: number }
/** Fanların yeneceği basınç, Pa: tünelin giriş + sürtünme + çıkış kaybı, yangın kaybı ve dışarıdan karşı basınç. Yuvarlanmaz. */
export function tunelKaybi({ u, L, W, H, yangin, karsi }: { u: number; L: number; W: number; H: number; yangin: number; karsi: number }): TunelKaybi {
  const Dh = (2 * W * H) / (W + H)
  const tunel = (k('jfGirisKayip') + (k('jfSurtunme') * L) / Dh + k('jfCikisKayip')) * 0.5 * k('rho') * u * u
  return { tunel, yangin, karsi, toplam: tunel + yangin + karsi }
}
