/* Basınç kaybı hesabı · PressureLoss — tek hesap yeri (Recep 10-28). Kaynak: Recep'in "Havalandırma basınç kaybı hesap tablosu" (Mecidiyeköy; EF-1/2, SF-1/2, TEF-1) — formüller birebir.
 * Kanal: eşdeğer çap Dh = 1,3·(a·b)^0,625/(a+b)^0,25 (yuvarlakta Dh = çap) · hız v = 1273,24·q/Dh² (q L/s) · Re = v·Dh/ν (ν = 17·10⁻⁶ m²/s)
 *   sürtünme λ = 1,325/[ln(ε/3,7Dh + 5,74/Re^0,9)]² (Swamee–Jain, ε = 0,15 mm) · R = 600·λ·v²/Dh (Pa/m) · dinamik basınç Pv = 0,6·v²
 *   `surtunme: 'altshul'` (TSR-336, MVZ-42 §1.4; Hesapla fan aracı): f' = 0,11(ε/D + 68/Re)^0,25, f' ≥ 0,018 ise f = f', değilse 0,85f' + 0,0028; ε = 0,09 mm, ν = 15,1·10⁻⁶ m²/s
 *   parça kaybı = Σζ·Pv (dirsek 0,35 · T 0,7 · damper 0,6 · serbest çıkış 1,0 · giriş 0,5 · diğer: verilen ζ)
 *   giriş/çıkış sayısı: 1 = serbest çıkış (hava hız basıncını dışarıda kaybeder), 2 = giriş + çıkış; her ek geçiş giriş sayılır
 * Eleman (menfez, panjur, filtre, ısıtıcı, BDD, davlumbaz): sabit Pa (üretici değeri; tabloda varsayılan).
 * Toplam = Σ · (1 + emniyet). Çıkan toplam, fanEgrisi.jsx'in istediği P'dir (debi Q ile birlikte → ModelList ihtiyaç süzmesi, Performance grafiği).
 * Saf hesap; ekran yok. Ürün seçici, Hesapla ve ileride "Hattı çiz" aynı işlevi kullanır. */
export const PARCA_ZETA = { dirsek: 0.35, te: 0.7, damper: 0.6, giris: 0.5, cikis: 1 };
export const ELEMAN_PA = { davlumbaz: 200, menfez: 50, panjur: 50, bdd: 60, g4Filtre: 100, aktifKarbon: 100, elektrikliIsitici: 40, /* ↑ Recep'in Excel tablosu */
  elektrostatikFiltre: 150, f7Filtre: 150, f9Filtre: 200, susturucu: 50, yanginDamperi: 20, geriDonussuzKlape: 30, uvUnite: 50, damlaTutucu: 40 }; /* ↑ GEÇİCİ tipik değerler (10-28, ortalama kirlilikte) — Recep / üretici değeriyle onaylanacak */
const SURTUNME = { swamee: { nu: 17e-6, puruz: 0.15 }, altshul: { nu: 1.51e-5, puruz: 0.09 } };
const girisCikisZeta = (n: number): number => Math.min(n, 1) * PARCA_ZETA.cikis + Math.max(0, n - 1) * PARCA_ZETA.giris;
/* dinamikHiz (Recep 10-28 'doğrusu neyse'): parça kaybındaki Pv hangi hızla? 'gercek' (varsayılan, ASHRAE/DIN EN 1505: kanaldaki gerçek hız q/(a·b)) · 'esdeger' (Excel tablosu: eşdeğer çaptaki hız — dikdörtgende biraz yüksek). Sürtünme her ikisinde eşdeğer çapla (Huebscher). */
export interface KanalGirdi {
  /** Debi, m³/h. */
  debi: number;
  /** Dikdörtgen kanal kenarları, mm (cap verilmezse). */
  a?: number;
  b?: number;
  /** Yuvarlak kanal çapı, mm. */
  cap?: number;
  /** Kanal boyu, m. */
  boy?: number;
  dirsek?: number;
  te?: number;
  damper?: number;
  girisCikis?: number;
  digerZeta?: number;
  puruz?: number;
  /** Sürtünme bağıntısı; verilmezse Swamee–Jain (Excel tablosu). */
  surtunme?: 'swamee' | 'altshul';
  dinamikHiz?: 'gercek' | 'esdeger';
}
export type HatParca = ({ tur: 'kanal' } & KanalGirdi) | { tur: 'eleman'; ad: string; pa?: number };
export function kanalKaybi({ debi, a = NaN, b = NaN, cap, boy = 0, dirsek = 0, te = 0, damper = 0, girisCikis = 0, digerZeta = 0, surtunme = 'swamee', puruz = SURTUNME[surtunme].puruz, dinamikHiz = 'gercek' }: KanalGirdi) {
  const Dh = cap ? cap : 1.3 * Math.pow(a * b, 0.625) / Math.pow(a + b, 0.25);
  const q = debi / 3.6, v = 1273.24 * q / (Dh * Dh), Re = v * Dh / 1000 / SURTUNME[surtunme].nu;
  const fA = 0.11 * Math.pow(puruz / Dh + 68 / Re, 0.25);
  const lam = surtunme === 'altshul' ? (fA >= 0.018 ? fA : 0.85 * fA + 0.0028) : 1.325 / Math.pow(Math.log(puruz / 3.7 / Dh + 5.74 / Math.pow(Re, 0.9)), 2);
  const vR = cap ? v : q * 1000 / (a * b), vP = dinamikHiz === 'esdeger' ? v : vR, R = 600 * lam * v * v / Dh, Pv = 0.6 * vP * vP;
  const zeta = dirsek * PARCA_ZETA.dirsek + te * PARCA_ZETA.te + damper * PARCA_ZETA.damper + girisCikisZeta(girisCikis) + digerZeta;
  const kanal = R * boy, parca = zeta * Pv;
  return { Dh, hiz: vR, hizEsdeger: v, Re, lam, R, Pv, zeta, kanal, parca, toplam: kanal + parca };
}
/* hat: [{ tur: 'kanal', debi, a, b | cap, boy, dirsek, te, damper, girisCikis, digerZeta } | { tur: 'eleman', ad, pa }] */
export function hatKaybi(hat: HatParca[], { emniyet = 0.15, dinamikHiz }: { emniyet?: number; dinamikHiz?: 'gercek' | 'esdeger' } = {}) {
  const satir = hat.map((p) => p.tur === 'kanal' ? { ...p, ...kanalKaybi(dinamikHiz ? { ...p, dinamikHiz } : p) } : { ...p, toplam: Number(p.pa != null ? p.pa : (ELEMAN_PA as Record<string, number>)[p.ad] || 0) });
  const ara = satir.reduce((s, x) => s + x.toplam, 0);
  return { satir, ara, emniyetPa: ara * emniyet, toplam: ara * (1 + emniyet) };
}
/* Hat eğrisi ve çalışma noktası burada YOK: fan eğrisiyle kesişim tek yerde — components/data/fanEgrisi.jsx (kesisim · calismaNoktasi; sistem eğrisi p = P·(q/Q)²). Bu dosya yalnız P'yi (toplam basınç kaybını) üretir. */
export const PressureLoss = { kanalKaybi, hatKaybi, PARCA_ZETA, ELEMAN_PA };
