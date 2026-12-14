'use client'

import React from 'react';
import { Button } from '../button/Button';
import { Panel } from '../surface/Panel';
import type { VhPencere } from '../shell/vh-global';

/* CatalogMode — aynı sayfanın katalog kipi (iş emri #2 blok 13 · iş emri #4 madde 5, Recep 10-24). Kapaktaki "Katalog modu" çipi açar; "Siteye dön" kapatır.
 * Bizim dilde yalnız çerçeve: zemin --primary-navy; üst çubuk (yapışkan): "‹ Siteye dön" (44) · başlık (Schibsted 18/700) · "‹ s. n / N ›" (44, tabular);
 *   masaüstünde altında atlama çipleri (tablo, eğri): 36 görünür / 44 basılır, seçili beyaz dolu.
 *   Mobil (ds-cevap 10-24f madde 3): üst çubuk tek satır ≤ 64 px (‹ Siteye dön · ‹ s. n / N ›); atlama çipleri ve modeller altta "Bölümler" düğmesiyle açılan panelde.
 * "Bu sayfadaki modeller" (ds-cevap 10-24f madde 4, Recep onaylı): katmandaki tıklanır adlardan çip listesi, 36 görünür / 44 basılır — asıl yol; sayfadaki adlar ek yol.
 *   Masaüstünde sayfanın altında; mobilde "Bölümler" panelinde (atlama çiplerinin altında).
 * Yazı tipi: arşiv Google Fonts bağlantısını çalışma anında ekliyordu; yeni sitede dışarıya istek yok. Katman yazısı `--yazi-katalog`
 *   (yoksa `--font-wordmark`) ailesini kullanır; Archivo 400–700 değişken yüzünü yerleşim sağlar.
 * Sayfa PDF görünümüyle, katalog gibi kalır: 595×842 en-boy; `zemin` görseli (yazısız katalog sayfası) + üstüne konumlu metin katmanı (gerçek yazı, seçilebilir, aranabilir)
 *   + tıklanır model adları (katmandaki öğenin 8. alanı model anahtarı → onModel). Metin boyu cqw: sayfa genişliğine göre ölçeklenir.
 *   Masaüstü sayfa en çok 820 px, ortada; mobilde ekran genişliğinde (kenar boşluğu yok), yakınlaştırma serbest.
 *   Katman öğesi: [x%, y% (taban çizgisi), boy cqw, yazı, kalın 0/1, renk, açı°, model anahtarı]. Kaynak: İçerik projesi lineo-sayfa/veri-sayfalari.js (yalnız okundu).
 *   Katman dile göre ayrı gelir (TR/EN); dizi değilse sayfa yazısı çizilmez (TR'ye düşülmez). Katman yokken kip açılmamalı: giriş çipini çağıran çizmez (K7).
 * Parça adres yazmaz; adres çağıranda. Teklif/sepet bu kipte yok. */
/** [x%, y% (taban çizgisi), boy cqw, yazı, kalın 0|1, renk, açı°, model anahtarı ('' = düz yazı; dizi = çok kodlu hücre)] */
export type CatalogKatmanOgesi = [number, number, number, string, number, string, number, (string | string[])?];
export interface CatalogSayfa {
  no: number;
  /** Yazısız katalog sayfası görseli. */
  zemin?: string;
  alt?: string;
  /** Konumlu metin katmanı (dile göre ayrı). Dizi değilse yazı çizilmez. */
  katman?: CatalogKatmanOgesi[] | null;
}
export interface CatalogModel { sku: string; ad: string; ozet?: string }
export interface CatalogModeProps {
  baslik: string;
  sayfalar: CatalogSayfa[];
  /** Katalogdaki toplam sayfa. */
  toplam?: number;
  sayfa?: number;
  onSayfa?: (no: number) => void;
  atlamalar?: Array<{ ad: string; no: number }>;
  onSiteyeDon?: () => void;
  /** Model adına basınca. Verilmezse adlar ve liste tıklanmaz. */
  onModel?: (anahtar: string) => void;
  /** Anahtarsız katman yazısı → model anahtarı (serinin model adıyla eşleme). */
  adEsle?: (yazi: string) => string | null;
  /** Verilirse modele basınca model kartı açılır; null → onModel. */
  modelBul?: (anahtar: string) => CatalogModel | null;
  onUrun?: (sku: string) => void;
  onTeklif?: (sku: string) => void;
  onKiyas?: (sku: string) => void;
  kiyasta?: (sku: string) => boolean;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
type Konum = { y: number; x: number | null };
type Secenek = CatalogModel & { k: string };
type Kart = Konum & { k: string; ad: string; sku?: string; ozet?: string; liste?: Secenek[]; geri?: Kart };

function Cip({ secili, mobil, onClick, children }: { secili: boolean; mobil: boolean; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: React.ReactNode }) {
  return <button data-etkin="genel" type="button" aria-pressed={secili} onClick={onClick} style={{ position: 'relative', flex: 'none', height: mobil ? 'var(--hedef-min)' : 'var(--kontrol-36)' /* telefonda görünür boy da 44 (TSR-61 şart 1) */, padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-on-dark) / 0.45)'), background: secili ? 'hsl(var(--surface-card))' : 'transparent', color: secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{children}</button>;
}

/** Klavye ve yardımcı teknoloji tıklaması: en yakın kod aranamaz, basılan düğme açılır. */
const koordinatsiz = (e: React.MouseEvent) => e.detail === 0;

export function CatalogMode({ adEsle, modelBul, onUrun, onTeklif, onKiyas, kiyasta, baslik, sayfalar = [], sayfa, onSayfa, atlamalar: atlamalar0 = [], onSiteyeDon, onModel, mobil = false, metin, style }: CatalogModeProps) {
  /* 11-28 (Recep 390, Punto Evo Gold): "Eğri" atlaması katman olarak gelmeyen bir sayfaya gidiyordu (sayfa listede yok → findIndex -1 → 1. sayfada kalıyordu). Yalnız var olan sayfaya atlama çizilir. */
  const atlamalar = atlamalar0.filter((a) => sayfalar.some((p) => p.no === a.no));
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [icS, setIcS] = React.useState(sayfalar[0] ? sayfalar[0].no : 1);
  const cur = sayfa ?? icS, i = Math.max(0, sayfalar.findIndex((p) => p.no === cur)), P = sayfalar[i];
  const git = (no: number) => { if (sayfa === undefined) setIcS(no); onSayfa?.(no); };
  const [panel, setPanel] = React.useState(false);
  const araId = React.useId();
  /* 11-28 TSR-58 (Recep): telefonda iki parmakla 6 kata kadar büyütme, bileşenin kendisinde. Sayfa gerçekten genişler (katman yazısı cqw ile yeniden dizilir → keskin); tarayıcının kendi büyütmesi 5 katta durup en küçük tablo yazısını ~12 px'te bırakıyordu. Çift dokunuş 1 ↔ 3 kat. Düğme yok. */
  const [zm, setZm] = React.useState(1), kapR = React.useRef<HTMLDivElement>(null), zR = React.useRef({ zm: 1 });
  const var_ = !!P;
  React.useEffect(() => { zR.current.zm = zm; }, [zm]);
    React.useEffect(() => { const el = kapR.current; if (!el || !mobil || !var_) return undefined; let d0 = 0, z0 = 1, son = 0; const uz = (t: TouchList) => Math.hypot((t[0]?.clientX ?? 0) - (t[1]?.clientX ?? 0), (t[0]?.clientY ?? 0) - (t[1]?.clientY ?? 0)), orta = (t: TouchList) => { const r = el.getBoundingClientRect(); return { x: ((t[0]?.clientX ?? 0) + (t[1]?.clientX ?? 0)) / 2 - r.left, y: ((t[0]?.clientY ?? 0) + (t[1]?.clientY ?? 0)) / 2 - r.top }; };
    const odak = (z1: number, o: { x: number; y: number }) => { const z2 = Math.max(1, Math.min(6, z1)), k = z2 / zR.current.zm; if (k === 1) return; const sx = el.scrollLeft, sy = el.scrollTop; zR.current.zm = z2; setZm(z2); requestAnimationFrame(() => { el.scrollLeft = (sx + o.x) * k - o.x; el.scrollTop = (sy + o.y) * k - o.y; }); };
    const bas = (e: TouchEvent) => { const ilk = e.touches[0]; if (e.touches.length === 2) { d0 = uz(e.touches); z0 = zR.current.zm; } else if (e.touches.length === 1) { const t = Date.now(); if (t - son < 300) { const r = el.getBoundingClientRect(); odak(zR.current.zm > 1.5 ? 1 : 3, { x: (ilk?.clientX ?? 0) - r.left, y: (ilk?.clientY ?? 0) - r.top }); e.preventDefault(); } son = t; } };
    const git2 = (e: TouchEvent) => { if (e.touches.length === 2 && d0) { e.preventDefault(); odak(z0 * uz(e.touches) / d0, orta(e.touches)); } };
    const bit = () => { d0 = 0; };
    el.addEventListener('touchstart', bas, { passive: false }); el.addEventListener('touchmove', git2, { passive: false }); el.addEventListener('touchend', bit);
    return () => { el.removeEventListener('touchstart', bas); el.removeEventListener('touchmove', git2); el.removeEventListener('touchend', bit); }; }, [mobil, var_]);
  /* 11-28 TSR-60 (zip 31 ölçümü 390): görüntüleyici seri sayfasının kaydırma yerinde açılıyordu (başlık satırı üstten kesik); açılınca kendi başına kayar (tek kaydırma yardımcısı, sabit çubuk payıyla). */
  const kokR = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { const el = kokR.current; if (!el) return; const z = setTimeout(() => { try { (window as VhPencere).VHBolumeKaydir?.(el, { ani: true }); } catch { /* kaydırma yapılamadıysa sessiz geç */ } }, 0); return () => clearTimeout(z); }, [var_]);
  /* 11-28 TSR-61 (TASARIM seçimi: Seçenek 1 + Seçenek 2'nin araması). Sayfadaki model koduna ya da "Bu sayfadaki modeller" çipine basınca model kartı açılır: ad, debi · ses, Kıyasla · Ürün sayfası · Teklif listesine ekle (tek dokunuş). Telefonda kart alttan (Panel, tek kaynak); masaüstünde sayfanın yanında, ekrana sığacak yerde. Arama "Bölümler" panelinin içinde (sabit alt şerit ve küçük resim şeridi yok — sayfa alanı küçülmez). modelBul verilmezse eski davranış: onModel doğrudan ürüne gider. */
  const [kart, setKart] = React.useState<Kart | null>(null), [eklendi, setEklendi] = React.useState<Record<string, number>>({}), [surum, yenile] = React.useState(0), [q, setQ] = React.useState(''), [vurgu, setVurgu] = React.useState('');
  const [sayfaNo, setSayfaNo] = React.useState(cur);
  if (sayfaNo !== cur) { setSayfaNo(cur); setZm(1); setKart(null); }
  const norm = (s: unknown) => String(s || '').toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').replace(/[\s"'”″]+/g, '');
  const konum = (el: Element | null): Konum => { let y = 0, x: number | null = null; try { const kr = kapR.current?.getBoundingClientRect(), r = el?.getBoundingClientRect(), W = document.documentElement.clientWidth; if (kr) { y = r ? r.bottom - kr.top + 8 : 0; x = W - kr.right >= 320 + 32 ? kr.width + 16 : Math.max(8 - kr.left, Math.min(kr.width - 320 - 8, W - kr.left - 320 - 16)); if (W - kr.right >= 320 + 32 && r) y = r.top - kr.top - 16; } } catch { /* yerleşim ölçülemezse kart üstte açılır */ } return { y: Math.max(0, y), x }; };
  /* Kartı açan öğe: kapanınca odak ona döner. */
  const acanR = React.useRef<HTMLElement | null>(null), kartR = React.useRef<HTMLDivElement>(null);
  const modelAc = (anahtar: string, el: HTMLElement) => {
    let k = anahtar;
    const KL = k.split(',').filter(Boolean);
    if (KL.length > 1) {
      const L: Secenek[] = modelBul ? KL.flatMap((c) => { const b = modelBul(c); return b ? [{ ...b, k: c }] : []; }) : KL.map((c) => ({ k: c, ad: c, sku: c }));
      const tek = L[0];
      if (!tek) return;
      if (L.length === 1 && modelBul) k = tek.k;
      else { acanR.current = el; setPanel(false); setKart({ liste: L, k: KL.join(','), ad: M('ds.kat-uygun-n', { n: L.length }), ...konum(el) }); return; }
    }
    const b = modelBul ? modelBul(k) : null;
    if (!b) { onModel?.(k); return; }
    acanR.current = el; setPanel(false); setKart({ ...b, k, ...konum(el) });
  };
  React.useEffect(() => { if (!kart || mobil) return undefined; kartR.current?.focus({ preventScroll: true }); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { setKart(null); acanR.current?.focus(); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [kart, mobil]);
  const kapatKart = () => { setKart(null); acanR.current?.focus(); };
  const bulunan = (() => { const n = norm(q); if (n.length < 2) return null; const R: Array<{ no: number; h: string[] }> = []; sayfalar.forEach((p) => { if (!Array.isArray(p.katman)) return; const h: string[] = []; p.katman.forEach((o) => { if (h.length < 3 && norm(o[3]).includes(n) && !h.includes(String(o[3]).trim())) h.push(String(o[3]).trim()); }); if (h.length) R.push({ no: p.no, h }); }); return R; })();
  /* telefonda sayfa yazısındaki model kodu küçük (tabloda satır aralığı 44 px'ten dar): her kodun basma alanı 44 px; komşu alanlar çakışırsa dokunuş en yakın koda gider (makale düzeyinde) */
  const yakinAc = (e: React.MouseEvent<HTMLElement>) => { if (koordinatsiz(e) || (mobil && zm > 1.5)) return; if (!mobil && !(e.target as Element).closest('[data-kat-model]')) return; /* masaüstü: doğrudan basılan kod, katmansız; telefon: 44 alan içinde en yakın kod */ const art = e.currentTarget, D = Array.from(art.querySelectorAll<HTMLElement>('[data-kat-model]')); let en: HTMLElement | null = null, uz = 30; for (const d of D) { const r = d.getBoundingClientRect(), dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.abs(e.clientY - (r.top + r.height / 2)), u = Math.hypot(dx, dy); if (u < uz) { uz = u; en = d; } } if (en) { e.preventDefault(); e.stopPropagation(); modelAc(en.getAttribute('data-kat-model') ?? '', en); } };
  if (!P) return null;
  const sira = (j: number) => { const p = sayfalar[j]; if (p) git(p.no); };
  /* 11-28 TSR-61 (denetim: s.39 "Tablo" sayfasının katmanında model anahtarı yok; 37 sayfadan 11'inde var): anahtarsız öğede yazı serinin model adıyla eşlenir (adEsle, çağıran) — tablodaki "ME 100/4\" LL" de tıklanır */
  /* 11-28 TSR-61 s.15/19 (OPS onayı): 8. alan tek kod (dize) ya da kod listesi (dizi, yazıdaki sırayla). İçeride anahtar "kod1,kod2" dizesi; tek kodda bugünkü gibi. */
  const anahD = (v: string | string[] | undefined) => (Array.isArray(v) ? (v.map((x) => String(x).trim()).filter(Boolean).join(',') || null) : v);
  const anah = Array.isArray(P.katman) ? P.katman.map((o) => anahD(o[7]) || (adEsle && o[3] && /\d/.test(o[3]) && String(o[3]).trim().length >= 4 ? adEsle(o[3]) : null) || null) : [];
  const modeller: Array<{ k: string; ad: string }> = []; if (Array.isArray(P.katman)) { const g: Record<string, number> = {}; P.katman.forEach((o, k) => { const a = anah[k]; if (!a) return; const L = String(a).split(','); L.forEach((c) => { if (g[c]) return; g[c] = 1; const b = L.length > 1 && modelBul ? modelBul(c) : null; modeller.push({ k: c, ad: L.length > 1 ? (b ? b.ad : c) : o[3] }); }); }); }
  const okS = (pasif: boolean): React.CSSProperties => ({ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid ' + (pasif ? 'hsl(var(--text-on-dark) / 0.25)' : 'hsl(var(--text-on-dark) / 0.6)'), background: 'transparent', color: pasif ? 'hsl(var(--text-on-dark-muted))' : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-h3)', cursor: pasif ? 'default' : 'pointer' });
  const nav = (
    <div data-katalog-nav="" style={{ display: 'flex', alignItems: 'center', gap: mobil ? '4px' : '8px', flex: mobil ? '1 1 100%' : 'none', justifyContent: mobil ? 'space-between' : undefined }}>
      <Button tur="ikon" type="button" onClick={() => sira(i - 1)} aria-disabled={i === 0} aria-label={M('ds.onceki-katalog-sayfasi')} style={okS(i === 0)}>‹</Button>
      <span aria-live="polite" style={{ minWidth: mobil ? 0 : '92px', flex: mobil ? '1 1 auto' : undefined, whiteSpace: 'nowrap', textAlign: 'center', fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{M('ds.katalog-sira', { i: i + 1, N: sayfalar.length, n: P.no })}</span>
      <Button tur="ikon" type="button" onClick={() => sira(i + 1)} aria-disabled={i === sayfalar.length - 1} aria-label={M('ds.sonraki-katalog-sayfasi')} style={okS(i === sayfalar.length - 1)}>›</Button>
    </div>
  );
  const don = <button data-ds-ozel="ozel" type="button" onClick={onSiteyeDon} style={{ flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.6)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>{M('ds.siteye-don')}</button>;
  const pad = mobil ? 'var(--space-page-mobile)' : 'var(--space-page)';
  const modelListe = modeller.length > 0 && onModel ? <div role="group" aria-label={M('ds.bu-sayfadaki-modeller')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}><span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-on-dark-muted))' }}>{M('ds.bu-sayfadaki-modeller')}</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>{modeller.map((m) => <Cip key={m.k} mobil={mobil} secili={!!(kart && kart.k === m.k)} onClick={(e) => modelAc(m.k, e.currentTarget)}>{m.ad}</Cip>)}</div></div> : null;
  const dugS = (ana: boolean): React.CSSProperties => ({ position: 'relative', flex: mobil ? '1 1 0' : 'none', minHeight: mobil ? 'calc(var(--hedef-dokunma, 44px) + 1px)' : 'var(--hedef-min)' /* kesirli ölçekte 44'ün altına inmesin (paket 5 madde 3) */, padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-dugme)', border: ana ? 'var(--cizgi-ince) solid transparent' : 'var(--cizgi-ince) solid hsl(var(--border-input, var(--border-control)))', background: ana ? 'hsl(var(--action-terracotta-deep))' : 'hsl(var(--surface-card))', color: ana ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' });
  const sku = kart?.sku ?? '';
  /* `surum` okunur: Derleyici, kıyas değişince bu değeri yeniden hesaplasın. */
  const kv = surum >= 0 && sku && kiyasta ? !!kiyasta(sku) : false, ke = !!eklendi[sku];
  const listeIc = kart && kart.liste ? <div data-kat-liste="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', color: 'hsl(var(--text-strong))' }}>{mobil ? null : <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', marginBottom: 'var(--bosluk-4)' }}><b style={{ flex: '1 1 auto', minWidth: 0, fontSize: 'var(--size-body)' }}>{kart.ad}</b><Button tur="ikon" type="button" onClick={kapatKart} aria-label={M('ds.kat-kapat')} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', margin: 'calc(-1 * var(--bosluk-10)) calc(-1 * var(--bosluk-10)) 0 0', border: 0, background: 'transparent', color: 'hsl(var(--text-body))', fontSize: 'var(--size-h3)', cursor: 'pointer' }}>×</Button></div>}<ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>{kart.liste.map((m) => <li key={m.k} style={{ display: 'flex', flexDirection: 'column' }}><button data-etkin="genel" type="button" onClick={() => { const b = modelBul ? modelBul(m.k) : null; if (!b) { onModel?.(m.k); return; } setKart({ ...b, k: m.k, geri: kart, y: kart.y, x: kart.x }); }} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-10)', boxSizing: 'border-box', border: 0, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row, var(--border-hairline)))', background: 'transparent', textAlign: 'left', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span><b style={{ fontSize: 'var(--size-body-small)', overflowWrap: 'anywhere' }}>{m.ad}</b>{m.ozet ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{m.ozet}</span> : null}</button></li>)}</ul></div> : null;
  const kartIc = kart && kart.liste ? listeIc : kart ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', color: 'hsl(var(--text-strong))' }}>{kart.geri ? <button data-ds-ozel="ozel" type="button" onClick={() => setKart(kart.geri ?? null)} style={{ position: 'relative', alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-4)', margin: 'calc(-1 * var(--bosluk-8)) 0 calc(-1 * var(--bosluk-6)) calc(-1 * var(--bosluk-4))', border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{'\u2039 ' + kart.geri.ad}</button> : null}
      {mobil ? null : <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}><b style={{ flex: '1 1 auto', minWidth: 0, fontSize: 'var(--size-body)', overflowWrap: 'anywhere' }}>{kart.ad}</b><Button tur="ikon" type="button" onClick={kapatKart} aria-label={M('ds.kat-kapat')} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', margin: 'calc(-1 * var(--bosluk-10)) calc(-1 * var(--bosluk-10)) 0 0', border: 0, background: 'transparent', color: 'hsl(var(--text-body))', fontSize: 'var(--size-h3)', cursor: 'pointer' }}>×</Button></div>}
      {kart.ozet ? <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{kart.ozet}</span> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        {onKiyas ? <button data-etkin="genel" type="button" aria-pressed={kv} onClick={() => { onKiyas(sku); yenile((n) => n + 1); }} style={dugS(false)}>{kv ? M('ds.kat-kiyasta') : M('ss.kiyasla')}</button> : null}
        {onUrun ? <button data-ds-ozel="ozel" type="button" onClick={() => onUrun(sku)} style={dugS(false)}>{M('ds.kat-urun')}</button> : null}
        {onTeklif ? <button data-ds-ozel="ozel" type="button" aria-live="polite" onClick={() => { onTeklif(sku); setEklendi((x) => ({ ...x, [sku]: 1 })); }} style={{ ...dugS(!ke), flex: mobil ? '1 1 100%' : 'none' }}>{ke ? M('t.listede') : M('t.teklif-listesine-ekle')}</button> : null}
      </div></div> : null;
  /* masaüstü kart: sayfanın sağındaki boşlukta; yer yoksa sayfanın üstünde sağa yaslı — hep ekran içinde (öneri 1604'te 79 px taşıyordu) */
  const kartEl = kart && !mobil ? <div ref={kartR} role="dialog" aria-label={kart.ad} tabIndex={-1} data-kat-kart="" style={{ position: 'absolute', zIndex: 15, top: (kart.y || 0) + 'px', left: (kart.x == null ? 8 : kart.x) + 'px', width: '320px', boxSizing: 'border-box', padding: 'var(--bosluk-16)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-kart-hover)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>{kartIc}</div> : null;
  const araEl = <div role="search" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <label htmlFor={araId} style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-on-dark-muted))' }}>{M('ds.kat-ara')}</label>
      <input id={araId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={M('ds.kat-ara-ipucu')} autoComplete="off" style={{ boxSizing: 'border-box', width: '100%', height: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.6)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body)' }} />
      {bulunan ? (bulunan.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}><span aria-live="polite" style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-on-dark-muted))' }}>{M('ds.kat-sonuc', { n: bulunan.length })}</span>{bulunan.slice(0, 30).map((r) => <button data-ds-ozel="ozel" key={r.no} type="button" onClick={() => { git(r.no); setVurgu(norm(q)); setPanel(false); }} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', border: 0, background: r.no === P.no ? 'hsl(var(--text-on-dark) / 0.14)' : 'transparent', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', textAlign: 'left', cursor: 'pointer' }}><b style={{ flex: 'none', minWidth: '52px', fontVariantNumeric: 'tabular-nums' }}>{M('ds.kat-sayfa', { n: r.no })}</b><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.h.join(' · ')}</span></button>)}</div> : <span aria-live="polite" style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-on-dark-muted))' }}>{M('ds.kat-sonuc-yok')}</span>) : null}
    </div>;
  return (
    <div ref={kokR} data-kip="katalog" style={{ background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', minHeight: '100%', paddingBottom: mobil ? 'calc(var(--alt-pay) + var(--bosluk-16))' : 'var(--bosluk-40)' /* 11-28: telefonda son satır alt gezinmenin altında kalmasın */, ...style }}>
      <div style={{ position: mobil ? 'relative' : 'sticky', top: 0, zIndex: 20, background: 'hsl(var(--primary-navy))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.18)', padding: (mobil ? '8px ' : '10px ') + pad, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
        <div style={{ display: 'flex', flexWrap: mobil ? 'wrap' : 'nowrap', alignItems: 'center', gap: mobil ? '8px' : '16px', minHeight: 'var(--hedef-min)' }}>{/* 11-28 TSR-60: telefonda iki satır — 1) Siteye dön · Bölümler, 2) ‹ sayaç › tam genişlik (tek satırda 77 px taşıyor, › ekran dışındaydı, sayaç kesiliyordu) */}
          {don}
          {mobil ? null : <span style={{ flex: '1 1 auto', minWidth: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{baslik}</span>}
          {mobil ? <><span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}><button type="button" aria-expanded={panel} onClick={() => setPanel(true)} style={{ flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.6)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, cursor: 'pointer' }}>{M('ds.bolumler')}</button></span>{nav}</> : <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}><button type="button" aria-expanded={panel} onClick={() => setPanel(true)} style={{ flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.6)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, cursor: 'pointer' }}>{'\u2315 ' + M('ds.bolumler')}</button>{nav}</span>}{/* 11-28: telefonda "Bölümler" başlık satırında (iri yüzen düğme ortada koyu bant içindeydi) */}
        </div>
        {!mobil && atlamalar.length > 0 ? <div role="group" aria-label={M('ds.dogrudan-git')} style={{ display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto', scrollbarWidth: 'none' }}>{atlamalar.map((a) => <Cip key={a.no + a.ad} mobil={mobil} secili={a.no === P.no} onClick={() => git(a.no)}>{M('ds.katalog-atlama', { ad: a.ad, n: a.no })}</Cip>)}</div> : null}
      </div>
      <div ref={kapR} data-katalog-kap="" style={{ position: 'relative', margin: mobil ? '12px 0 0' : '28px auto 0' /* 11-28 TSR-60: telefonda sayfa kartı yanlarda 32 px içerideydi (kap dolgusu + kendi kenarı); artık yalnız kabın dolgusu */, maxWidth: mobil ? 'none' : '820px', touchAction: mobil ? 'pan-x pan-y' : 'pan-x pan-y pinch-zoom', ...(mobil ? { overflow: zm > 1 ? 'auto' : 'hidden', maxHeight: zm > 1 ? '78vh' : 'none', overscrollBehavior: 'contain', borderRadius: 'var(--radius-kucuk)' } : {}) }}>
        <article onClickCapture={onModel || modelBul ? yakinAc : undefined} aria-label={M('ds.katalog-sayfa-ust', { n: P.no })} style={{ position: 'relative', width: mobil ? (zm * 100) + '%' : '100%', borderRadius: mobil ? 'var(--radius-kucuk)' : 0, aspectRatio: '595 / 842', containerType: 'inline-size', overflow: 'hidden', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontFamily: 'var(--yazi-katalog, var(--font-wordmark))', fontStretch: '88%', boxShadow: mobil ? 'none' : 'var(--shadow-kart-hover)' }}>
          {P.zemin ? <img src={P.zemin} alt={P.alt || ''} decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', userSelect: 'none', pointerEvents: 'none' }} /> : null}
          {Array.isArray(P.katman) ? P.katman.map((o, k) => {
            const [x, y, b, t, kalin, renk, aci] = o, model = anah[k];
            const st: React.CSSProperties = { position: 'absolute', left: x + '%', top: y + '%', fontSize: b + 'cqw', lineHeight: 1, whiteSpace: 'pre', color: renk || 'hsl(var(--text-strong))', fontWeight: kalin ? 700 : 400, transform: 'translateY(-80%)' + (aci ? ' rotate(' + (-aci) + 'deg)' : ''), transformOrigin: '0 80%' };
            const vr = vurgu && norm(t).includes(vurgu);
            return model && onModel ? <button key={k} type="button" data-kat-model={model} aria-haspopup={modelBul ? 'dialog' : undefined} onClick={(e) => { if (mobil && zm <= 1.5 && !koordinatsiz(e)) return; /* telefonda yakinAc seçer */ modelAc(model, e.currentTarget); }} style={{ ...st, padding: 0, outline: vr || (kart && kart.k === model) ? 'var(--cizgi-orta) solid hsl(var(--action-terracotta-deep))' : undefined, outlineOffset: '1px', margin: 0, border: 0, borderBottom: 'var(--cizgi-orta) solid hsl(var(--primary-navy))', background: 'transparent', fontFamily: 'inherit', fontStretch: 'inherit', fontSize: b + 'cqw', fontWeight: kalin ? 700 : 400, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'max(100%, calc(var(--hedef-dokunma, 44px) + 1px))', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translate(-50%,-50%)', pointerEvents: mobil ? 'auto' : 'none' /* 11-28 OPS zip 33 5: telefonda katman dokunuşu alır (ölçülür 45 px; çakışan komşularda seçim yakinAc ile en yakın koda); masaüstünde katman tıklamayı yakalamaz (komşu satırı açardı); 44 katman yalnız ölçü, seçim yakinAc'ta */ }}></span>{t}</button> : <span key={k} style={vr ? { ...st, background: 'hsl(var(--action-terracotta-deep) / 0.18)', outline: 'var(--cizgi-ince) solid hsl(var(--action-terracotta-deep))' } : st}>{t}</span>;
          }) : null}
        </article>
        {!mobil && modelListe ? <div style={{ marginTop: 'var(--bosluk-20)' }}>{modelListe}</div> : null}
        {!mobil && kart ? kartEl : null}
      </div>
      
      {mobil && kart ? <Panel acik mobil onKapat={() => setKart(null)} metin={metin} baslik={kart.ad}>{kartIc}</Panel> : null}
      {(
        <Panel koyu acik={!!panel} mobil={mobil} genislik={420} onKapat={() => setPanel(false)} metin={metin} baslik={M('ds.bolumler')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
            {araEl}
            {atlamalar.length > 0 ? <div role="group" aria-label={M('ds.dogrudan-git')} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>{atlamalar.map((a) => <Cip key={a.no + a.ad} mobil={mobil} secili={a.no === P.no} onClick={() => { git(a.no); setPanel(false); }}>{M('ds.katalog-atlama', { ad: a.ad, n: a.no })}</Cip>)}</div> : null}
            {mobil ? modelListe : null}
          </div>
        </Panel>
      )}
    </div>
  );
}
