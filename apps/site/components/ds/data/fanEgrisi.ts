/* Fan eğrisi hesabı — tek yer (Recep 10-27: süzme fan eğrisine göre). Performance grafiği ve ModelList süzmesi bunu kullanır.
 * Sistem eğrisi p = P·(q/Q)²; kademe eğrisiyle kesişim debisi q₀. r = q₀ / Q · r ≥ 0,98 yeter (r > 1,3 gereğinden büyük) · 0,9 ≤ r < 0,98 sınırda · r < 0,9 yetmez (TSR-349, OPS-1024: istenen debinin en çok %2 altı yeter; dayanak eğri okuma payı). Eğri yoksa 'yok'. */
import { formatNumber } from './bicim';
/** [debi, basınç] noktası. */
export type EgriNokta = [number, number];
export interface FanKademe { ad: string; pq?: EgriNokta[] | null }
export interface KesisimNokta { q: number; p: number | null }
export interface CalismaNoktasi { i: number; ad: string; x: KesisimNokta; r: number; h: string }
export const egriAra = (pts: EgriNokta[] | null | undefined, x: number): number | null => { if (!pts || !pts.length) return null; if (x < pts[0]![0] || x > pts[pts.length - 1]![0]) return null; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!; if (x <= x1) return x1 === x0 ? y0 : y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return pts[pts.length - 1]![1]; };
export const kesisim = (pq: EgriNokta[] | null | undefined, Q: number, P: number): KesisimNokta | null => {
  if (!pq || pq.length < 2 || !(Q > 0) || !(P >= 0)) return null; const f = (q: number) => (egriAra(pq, q) ?? 0) - P * (q / Q) * (q / Q);
  const qMax = pq[pq.length - 1]![0]; let a = pq[0]![0]; const fa = f(a); if (fa < 0) return null; /* eğrinin ilk noktasında bile hat basıncı fan basıncının üstünde: katalog aralığında kesişim yok; ilk noktayı çalışma noktası saymak yanlış "yeter" üretiyordu (TSR-312, Slimroof 500 T ES) */
  const N = 200; for (let i = 1; i <= N; i++) { const b = pq[0]![0] + (qMax - pq[0]![0]) * i / N, fb = f(b); if (fb <= 0) { let lo = a, hi = b; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } const q = (lo + hi) / 2; return { q, p: egriAra(pq, q) }; } a = b; }
  return { q: qMax, p: egriAra(pq, qMax) };
};
/** Yeter oranı 0,98: fan, istenen debinin en çok %2 altında kalıyorsa "yeter" (Recep kararı OPS-1024, 2 Ocak 2027; prototip r ≥ 1 der, fark karardır). Dayanak: eğri okuma payı (ktl244 manifesti). Tek sabit; fan-secim.ts, Performance.tsx ve seri önerisi buradan alır.
 * Eşik ayrıca 1e-6 düşüktür: kesişim ikili aramayla bulunur ve çizginin hemen altından döner; nokta tam sınırdayken r = 0,98 − ε çıkıp "sınırda" diyordu. ε ölçüldü: 6 eğri biçimi, her birinde 999 nokta, en çok 1,4e-9. Bu pay yalnız sayısal hatayı karşılar; hüküm toleransı DEĞİLDİR. */
export const YETER_ORAN = 0.98;
export const YETER_ESIK = YETER_ORAN - 1e-6;
/** Gerçek debi gizlenmez: en çok bir ondalık (249,6 m³/h "250" diye yuvarlanıp eksik saklanmaz). */
export const debiYaz = (q: number | null | undefined, yerel = 'tr-TR'): string => formatNumber(q, 1, yerel) ?? '';
/** Oran yüzdesi bir ondalığa AŞAĞI yuvarlanır: %99,98 "%100" yazılıp eksik gizlenmez; 1e-9 payı sınır değerlerin kayan noktayla bir alta düşmesini önler. */
export const oranYuzde = (r: number | null | undefined): number => Math.floor((r ?? 0) * 1000 + 1e-9) / 10;
export const oranYaz = (r: number | null | undefined, yerel = 'tr-TR'): string => formatNumber(oranYuzde(r), 1, yerel) ?? '';
export const hukum = (r: number | null | undefined) => r == null ? 'yok' : r >= YETER_ESIK ? (r > 1.3 ? 'buyuk' : 'yeter') : r >= 0.9 ? 'sinirda' : 'yetmez';
/* Bir modelin bütün kademeleri için: ihtiyaca yeten ilk (en düşük) kademe; yoksa en yüksek kademenin hükmü. */
export const calismaNoktasi = (kademeler: ReadonlyArray<FanKademe> | null | undefined, Q: number, P: number): CalismaNoktasi | null => {
  if (!(Q > 0) || !(P >= 0) || !kademeler || !kademeler.length) return null;
  const K = kademeler.map((k, i) => { const pq = (k.pq || []).slice().sort((a, b) => a[0] - b[0]); const x = pq.length >= 2 ? kesisim(pq, Q, P) : null, r = x ? x.q / Q : null; return { i, ad: k.ad, x, r, h: hukum(r) }; }).filter((k): k is CalismaNoktasi => !!k.x);
  if (!K.length) return null;
  return K.find((k) => k.r >= YETER_ESIK) || K[K.length - 1]!;
};
/* Şablonlar için (DesignSystem.FanEgrisi): aynı hesap, kopya yok. */
export const FanEgrisi = { calismaNoktasi, kesisim, hukum };
