/* Liste araması tek yer (f-96 Recep onayı 'arama genişletilsin'; dayanak Odoo 19 "Search, filter, and group records": yazılana göre alan önerisi, seçilen alan çip olur, seçilmezse bütün alanlar).
 * aramaSinif: rakam → sayi (Belge no · Tutar) · harf → metin (Müşteri · Ürün) · karışık → kod (Ürün kodu).
 * aramaBul: Türkçe harf farkı yok sayılır (ş=s, ı=i …); bulunmazsa 4+ harfli kelimede 1, 8+ harflide 2 harf yazım hatası tolere edilir; rakam aramasında ayraç (. ,) yok sayılır.
 * aramaVurgula: bulunan yer <mark> (DataTable aramaVurgu). Kayıt alanları VHListe.kur (o.alanlar) ve sayfalar aynı işlevi kullanır (window.DesignSystem_4f7164.ListToolbar.arama). */
import React from 'react';
/** Liste alanı (VHListe.kur o.alanlar): id, tür (sayi · metin · kod), kayıttan değer. */
export interface AramaAlan { id: string; ad?: string; tur?: string | string[]; deger: (k: unknown) => unknown }
type Yer = { i: number; n: number };
const HARF: Record<string, string> = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
export const aramaNorm = (s: unknown) => { const t = String(s == null ? '' : s).toLocaleLowerCase('tr'); let o = ''; for (const c of t) o += HARF[c] || c; return o; };
export const aramaSinif = (q: unknown) => { const t = String(q || '').trim(); if (!t) return ''; if (/^[\d\s.,\-+/₺$€%]+$/.test(t)) return 'sayi'; if (!/\d/.test(t)) return 'metin'; return 'kod'; };
const mesafe = (a: string, b: string, k: number) => { if (Math.abs(a.length - b.length) > k) return k + 1; let o = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const y = [i]; let en = i; for (let j = 1; j <= b.length; j++) { y[j] = Math.min(o[j]! + 1, y[j - 1]! + 1, o[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); if (y[j]! < en) en = y[j]!; } if (en > k) return k + 1; o = y; } return o[b.length]!; };
/* → [{ i, n }] (metindeki yerler; her kelime için biri) ya da null */
const bulN = (nm: string, q: string): Array<Yer | null> | null => {
  const K = aramaNorm(q).trim().split(/\s+/).filter(Boolean); if (!K.length) return []; const Y: Array<Yer | null> = [];
  for (const w of K) {
    const i = nm.indexOf(w); if (i >= 0) { Y.push({ i, n: w.length }); continue; }
    if (/^[\d.,]+$/.test(w)) { const d = w.replace(/[.,]/g, ''); if (d && nm.replace(/[^\d]/g, '').includes(d)) { Y.push(null); continue; } return null; }
    if (w.length < 4) return null; const k = w.length >= 8 ? 2 : 1; let bul: Yer | null = null; const re = /[\p{L}\p{N}]+/gu; let m: RegExpExecArray | null;
    while ((m = re.exec(nm)) && !bul) { const s = m[0]!; for (const L of [w.length, w.length - 1, w.length + 1]) { if (L < 3 || L > s.length) continue; if (mesafe(w, s.slice(0, L), k) <= k) { bul = { i: m.index, n: L }; break; } } }
    if (!bul) return null; Y.push(bul);
  }
  return Y;
};
export const aramaBul = (metin: string, q: string) => bulN(aramaNorm(metin), q);
export const aramaEslesir = (metin: string, q: string) => !!aramaBul(metin, q);
const MARK: React.CSSProperties = { background: 'hsl(var(--warn-amber) / 0.3)', color: 'inherit', borderRadius: 'var(--bosluk-2)', padding: 0 };
export const aramaVurgula = <T,>(metin: T, q: string | undefined): T | React.ReactNode[] => {
  if (typeof metin !== 'string' || !q || !String(q).trim()) return metin; const Y = (aramaBul(metin, q) || []).filter((y): y is Yer => !!y).sort((a, b) => a.i - b.i); if (!Y.length) return metin;
  const P: React.ReactNode[] = []; let s = 0; Y.forEach((y, j) => { if (y.i < s) return; if (y.i > s) P.push(metin.slice(s, y.i)); P.push(<mark key={j} data-vh-vurgu="" style={MARK}>{metin.slice(y.i, y.i + y.n)}</mark>); s = y.i + y.n; }); if (s < metin.length) P.push(metin.slice(s)); return P;
};
/* Alan önerisi sırası: yazılanın sınıfına uyan alanlar önce (sayi → sayi, metin → metin, kod → kod, sonra metin). */
export const aramaOner = <A extends { tur?: string | string[] }>(q: string, alanlar: A[] | null | undefined): A[] => { const s = aramaSinif(q); if (!s || !alanlar || !alanlar.length) return []; const p1 = (t: string) => (t === s ? 0 : (s === 'kod' && t === 'metin') || (s === 'metin' && t === 'kod') ? 1 : 2), p = (a: A) => Math.min(...([] as string[]).concat(a.tur || 'metin').map(p1)); return alanlar.filter((a) => p(a) < 2).sort((a, b) => p(a) - p(b)); };
/* Kayıt eşleşmesi: alan seçiliyse yalnız o alan, değilse bütün alanlar (alan.deger(k) → yazı ya da yazı dizisi). */
/* f-100 Recep (hız): kayıt başına alan metinleri bir kez normalleştirilip saklanır (kayıt nesnesi değişince — kaydetmede yeni nesne — kendiliğinden yenilenir). */
const ONB = new WeakMap<object, { imza: string; by: Record<string, string>; hepsi: string }>(), metinAl = (a: AramaAlan, k: unknown) => { const v = a.deger(k); return Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v); };
const onbellek = (k: unknown, alanlar: AramaAlan[]) => { if (!k || typeof k !== 'object') return null; const imza = alanlar.map((a) => a.id).join('|'); let e = ONB.get(k); if (!e || e.imza !== imza) { const by: Record<string, string> = {}; alanlar.forEach((a) => { by[a.id] = aramaNorm(metinAl(a, k)); }); e = { imza, by, hepsi: alanlar.map((a) => by[a.id]).join(' \u2002 ') }; ONB.set(k, e); } return e; };
export const aramaKayit = (k: unknown, q: string | null | undefined, alanlar: AramaAlan[] | undefined, alan?: string) => { if (!String(q || '').trim()) return true; const AL = alanlar || [], e = onbellek(k, AL); if (e) return !!bulN(alan ? e.by[alan] || '' : e.hepsi, q!); const L = AL.filter((a) => !alan || a.id === alan); return aramaEslesir(L.map((a) => metinAl(a, k)).join(' \u2002 '), q!); };
export const arama = { norm: aramaNorm, sinif: aramaSinif, bul: aramaBul, eslesir: aramaEslesir, vurgula: aramaVurgula, oner: aramaOner, kayit: aramaKayit };
