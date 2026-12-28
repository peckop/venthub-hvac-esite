'use client'

import React from 'react';
import { MedyaImg } from '../photo/MedyaImg';
import { Chip } from '../surface/Chip';
import { Panel } from '../surface/Panel';
import { ScrollArrows } from './ScrollArrows';
import type { VhPencere } from '../shell/vh-global';

/* Ürün bulucu · ProductFinder — ürüne ulaşma aracı, her seviyede aynı seçim. kip 'is' (Ürünler, Grup · v2 Recep 10-31) · kip 'ozet' (Tür, Seri: Seçiminiz + ← Seçiminize dön + Koşullar).
 * v1 'tam' kipi (amaç/ortam/montaj cümlesi) 10-31'de kaldırıldı; yerini 'is' aldı (mükerrer yok). Boyutlandırma (debi, basınç) bu parçanın işi değil. */
export type ConditionKey = 'ortam' | 'montaj' | 'amac';
export interface ProductFinderKosul { id?: string; ad: string; secili?: boolean; disabled?: boolean; onClick?: () => void; }
/** kip 'is' ilk boşluk penceresinde işlerin başlığı (birden çok grupta). */
export interface ProductFinderGrup { id: string; ad: string; n: number }
/** İş (ilk boşluk, hızlı seçim şeridi): foto ve alt yalnız arşiv kullanımından (d.ts'te yoktu). */
/** `n` ölçülmediyse verilmez: kart sayıyı hiç yazmaz ("0 model" yanlış bilgi olur). `href` verilirse kart bağlantı (`<a>`) olarak çizilir ve `isSec` yerine adrese gider. */
export interface ProductFinderIs { id: string; ad: string; n?: number; grup: string; alt?: string; foto?: string | null; href?: string }

interface KartEtiketiProps {
  href: string | undefined
  role: string
  'aria-selected': boolean
  title: string | undefined
  onClick: () => void
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => void
  onMouseLeave: (e: React.MouseEvent<HTMLElement>) => void
  style: React.CSSProperties
  children: React.ReactNode
}

/** Hızlı seçim kartının kabı: adres varsa bağlantı, yoksa düğme (görünüm aynı). */
function KartEtiketi({ href, onClick, style, children, ...ortak }: KartEtiketiProps) {
  if (href !== undefined) return <a href={href} style={{ ...style, textDecoration: 'none' }} {...ortak}>{children}</a>
  return <button type="button" onClick={onClick} style={style} {...ortak}>{children}</button>
}
/** Sorun ya da ihtiyaç (ilk boşluk gruplarından biri). */
export interface ProductFinderIhtiyac { id: string; ad: string; n: number; alt?: string }
export interface ProductFinderSoru { id: string; kat: 1 | 2; ad: string; son?: string; deger?: string | null; degerAd?: string | null; sabit?: boolean; sabitAd?: string; secenekler: Array<{ id: string; ad: string; n: number }> }
/** { t: 'is' | 'sorun' | 'ihtiyac', id, c: { ortam, montaj, faz, … } } — arşivde gevşek kayıt tipiydi (tip yasağı: daraltıldı). */
export interface ProductFinderSecim { t?: 'is' | 'sorun' | 'ihtiyac'; id?: string; c?: Record<string, string | null> }
export interface ProductFinderProps {
  /** 'is' (v2 · Ürünler, Grup: yalnız soru — cümle (işler ilk boşlukta), teknik, özet; sonucu çağıran CategoryCard ile çizer) · 'ozet' (Tür, Seri: Seçiminiz + koşullar) · 'tam' kaldırıldı (10-31). */
  kip?: 'is' | 'ozet';
  /** kip 'is' · hepsi çağırandan (VHKatalog.bulucu.kurIs). gruplar ilk boşluk penceresinde işlerin başlığı (birden çok grupta). */
  gruplar?: ProductFinderGrup[];
  isler?: ProductFinderIs[];
  /** Hızlı seçim şeridi (kip 'is'): fotoğraflı iş kartları. */
  hizli?: ProductFinderIs[];
  ihtiyaclar?: ProductFinderIhtiyac[];
  sorunlar?: ProductFinderIhtiyac[];
  /** kip 'is': kat 1 cümlede (iç/dış, nereye), kat 2 "Biliyorsanız ekleyin" (mobilde Teknik tercih paneli). sabit: tek seçenek kaldı, kendiliğinden doldu. */
  sorular?: ProductFinderSoru[];
  sonuc?: { n: number; turN: number } | null;
  mekan?: { ad: string; href?: string; onClick?: (e: React.MouseEvent) => void } | null;
  /** Erişilebilir ad ("Ne için arıyorsunuz?"). */
  ust?: string;
  /** Koşul çipleri (ATEX, kimyasal, 60 °C, ses, verim…); ad sayıyı taşır, sayımı çağıran yapar. */
  kosullar?: ProductFinderKosul[];
  /** kip 'ozet': cümlenin kısa hali (ör. "Egzoz için · binanın içine · kanal hattına"). */
  ozet?: string;
  /** kip 'ozet': "← Seçiminize dön". */
  onDon?: (e: React.MouseEvent) => void;
  /** Özetteki sonuç sayısı (ince ayar sonrası); verilmezse türlerden sayılır. */
  sonucN?: number;
  secim?: ProductFinderSecim;
  onSecim?: (secim: ProductFinderSecim) => void;
  /** Sonuç yokken sayaçta gösterilen model sayısı (arşiv kodunda; d.ts'te yoktu). */
  adet?: number;
  /** Görünüm 4 (koyu) vitrin dönüşümü (arşiv kodunda; d.ts'te yoktu). */
  vitrin?: Array<{ ad: string; n: number; foto?: string | null }>;
  /** Görünüm denemesi '1'–'7' (arşivde GEÇİCİ; varsayılan '2', Recep 10-31). */
  gorunum?: string;
  mobil?: boolean;
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
export function ProductFinder(props: ProductFinderProps) { if (props.kip === 'is') return <IsBulucu {...props} />; return <OzetBulucu {...props} />; }
function OzetBulucu({ kosullar = [], ozet, onDon, mobil = false, metin, style }: ProductFinderProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = String(s).split('{' + x + '}').join(String(v[x])); return s; };
  const kosulSatir = kosullar.length ? <div role="group" aria-label={M('ds.kosul-ince')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-10)' }}><span style={{ flex: 'none', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--text-body))', marginRight: 'var(--bosluk-4)' }}>{M('ds.kosul-ince')}</span>{kosullar.map((k) => <Chip key={k.id || k.ad} secili={!!k.secili} disabled={!!k.disabled} onClick={k.onClick}>{k.ad}</Chip>)}</div> : null;
  const kart: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-14)' : 'var(--bosluk-18)', padding: mobil ? 'var(--bosluk-20) var(--bosluk-18)' : 'var(--bosluk-28) var(--bosluk-32) var(--bosluk-24)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart-buyuk)', fontFamily: 'var(--font-sans)', ...style };
  return (
    <section aria-label={M('ds.kosul-secim')} style={{ ...kart, gap: 'var(--bosluk-14)', padding: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-20) var(--bosluk-24)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-14)' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{M('ds.kosul-secim')}</span>
        {ozet ? <span style={{ fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{ozet}</span> : null}
        {onDon ? <a href="#" onClick={(e) => { e.preventDefault(); onDon(e); }} style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}>{M('ds.kosul-don')}</a> : null}
      </div>
      {kosulSatir}
    </section>
  );
}

/* kip 'is' (v2 · Recep 10-31 görev kuralı): kutu YALNIZ SORU SORAR — gezinme ağaçta, sonuç sayfanın gövdesinde (CategoryCard). Her sayfada aynı ince bant.
 * Sıra: cümle (iş/sorun · iç/dış · nereye) → "Biliyorsanız ekleyin" (teknik; baştan açık, bilen kullanıcı doğrudan başlar) → özet. İşler yalnız ilk boşluğun penceresinde (grup başlıklı).
 * Hesap çağırandan (katalog.js bulucu.kurIs). Parça yalnız açık pencereyi tutar. Mobil: çipler yana kayar, seçenekler Panel'de (alttan). */
function IsBulucu({ gruplar = [], isler = [], hizli = [], ihtiyaclar = [], sorunlar = [], sorular = [], secim = {}, onSecim, sonuc, mekan, ust, adet, vitrin = [], gorunum, mobil = false, metin, style }: ProductFinderProps) {
  const [silU, setSilU] = React.useState<string | null>(null) /* 11-24 seçim A: üstüne gelinen ✓ */;
  const G = String(gorunum || '2') /* Recep 10-31: masaüstü ve mobil 2 (bölmeli çubuk) */, KOYU = G === '4', MET = G === '5' /* GEÇİCİ (Recep 10-31): 8 görünüm denemesi · karar sonrası seçilen kalır, ötekiler silinir */;
  const [vi, setVi] = React.useState(0), [atla, setAtla] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => { if (!KOYU || vitrin.length < 2) return undefined; const t = setInterval(() => setVi((x) => (x + 1) % vitrin.length), 3200); return () => clearInterval(t); }, [KOYU, vitrin.length]);
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = String(s).split('{' + x + '}').join(String(v[x])); return s; };
  const [ac, setAc] = React.useState<string | null>(null), kR = React.useRef<HTMLElement>(null);
  React.useEffect(() => { if (!ac || mobil) return undefined; const d = (e: MouseEvent) => { if (kR.current && !kR.current.contains(e.target as Node)) setAc(null); }, k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAc(null); }; document.addEventListener('mousedown', d); document.addEventListener('keydown', k); return () => { document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k); }; }, [ac, mobil]);
  const yaz = (yeni: ProductFinderSecim) => { onSecim?.(yeni); };
  const isSec = (id: string) => { yaz(secim.t === 'is' && secim.id === id ? { c: secim.c } : { t: 'is', id, c: secim.c || {} }); setAc(null); };
  const cevap = (q: string, v: string | null) => { const c = { ...(secim.c || {}) }; c[q] = v == null || c[q] === v ? null : v; yaz({ ...secim, c }); if (!(mobil && ac === 'tek')) setAc(null); };
  const ok = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M6 9l6 6 6-6"></path></svg>;
  const secenek = (key: string, ad: string, n: number | null | undefined, se: boolean, onClick: () => void, alt?: string) => (
    <button key={key} type="button" role="option" aria-selected={se} onClick={onClick} onMouseEnter={(e) => { if (!se) e.currentTarget.style.background = 'hsl(var(--surface-subtle))'; }} onMouseLeave={(e) => { if (!se) e.currentTarget.style.background = 'transparent'; }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', width: '100%', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-12)', boxSizing: 'border-box', border: 0, borderRadius: 'var(--radius-kucuk, 10px)', background: se ? 'hsl(var(--p2-tint))' : 'transparent', textAlign: 'left', font: 'inherit', fontSize: 'var(--size-body)', fontWeight: se ? 700 : 500, lineHeight: 1.3, color: se ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-strong))', cursor: 'pointer' }}>
      <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}><span>{ad}</span>{alt ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 400, color: 'hsl(var(--text-body))' }}>{alt}</span> : null}</span>{n != null ? <span style={{ flex: 'none', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M('ds.bul-n-model', { n })}</span> : null}
    </button>
  );
  const etiketS: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' };
  const grupBas = (t: string) => <span style={{ display: 'block', gridColumn: '1 / -1', padding: 'var(--bosluk-8) var(--bosluk-12) var(--bosluk-4)', ...etiketS, color: 'hsl(var(--primary-navy))' }}>{t}</span>;
  const ilkListe = (<>
    {sorunlar.length ? grupBas(M('ds.bul-grup-sorun')) : null}{sorunlar.map((x) => secenek('s-' + x.id, x.ad, x.n, secim.t === 'sorun' && secim.id === x.id, () => { yaz(secim.t === 'sorun' && secim.id === x.id ? { c: secim.c } : { t: 'sorun', id: x.id, c: secim.c || {} }); setAc(null); }, x.alt))}
    {ihtiyaclar.length ? grupBas(M('ds.bul-grup-ihtiyac')) : null}{ihtiyaclar.map((x) => secenek('h-' + x.id, x.ad, x.n, secim.t === 'ihtiyac' && secim.id === x.id, () => { yaz(secim.t === 'ihtiyac' && secim.id === x.id ? { c: secim.c } : { t: 'ihtiyac', id: x.id, c: secim.c || {} }); setAc(null); }, x.alt))}
  </>) /* Recep 10-31: ilk boşluk = Bir sorunum var + Bir ihtiyacım var (v1 yapısı geri); işler ayrı hızlı seçimde */;
  const qListe = (q: ProductFinderSoru) => (<>{q.secenekler.map((o) => secenek(o.id, o.ad, o.n, q.deger === o.id, () => cevap(q.id, o.id)))}{q.deger != null ? secenek('-', M('ds.bul-fark'), null, false, () => cevap(q.id, null)) : null}</>);
  const pencere = (k: string, ic: React.ReactNode, gen?: string) => (ac === k && !mobil ? <div role="listbox" style={{ position: 'absolute', zIndex: 30, top: 'calc(100% + 8px)', left: 0, width: gen || '300px', maxHeight: '480px', overflowY: 'auto', display: k === 'ilk' ? 'grid' : 'block', gridTemplateColumns: '1fr 1fr', columnGap: 'var(--bosluk-8)', alignItems: 'start', padding: 'var(--bosluk-8)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)', fontFamily: 'var(--font-sans)', letterSpacing: 0 }}>{ic}</div> : null);
  /* Boşluk (Recep 10-31 öneri 8): beyaz kapsül (köşe sayısı kaldırıldı — kullanıcıya bilgi vermiyordu); seçili petrol, kendiliğinden dolan yarı saydam petrol. kucuk: teknik satırı. */
  const bosD = (k: string, etiket: React.ReactNode, durum: 'bos' | 'secili' | 'sabit', onClick?: (() => void) | null, n?: number, kucuk?: boolean) => (
    <button type="button" aria-haspopup="listbox" aria-expanded={ac === k} onClick={onClick || (() => setAc(ac === k ? null : k))} onMouseEnter={(e) => { if (durum === 'bos') e.currentTarget.style.boxShadow = '0 0 0 2px hsl(var(--primary-navy))'; }} onMouseLeave={(e) => { if (durum === 'bos') e.currentTarget.style.boxShadow = kucuk ? 'none' : '0 1px 0 hsl(var(--primary-navy) / 0.12), 0 4px 14px hsl(var(--primary-navy) / 0.08)'; }} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '6px', margin: kucuk ? 0 : '0 2px', height: MET && !kucuk ? 'auto' : kucuk ? '36px' : (mobil ? '38px' : '44px'), padding: MET && !kucuk ? '0 2px' : kucuk ? '0 var(--bosluk-12)' : '0 var(--bosluk-16)', border: kucuk && durum === 'bos' ? 'var(--cizgi-ince) solid hsl(var(--primary-navy) / 0.22)' : 0, borderRadius: MET && !kucuk ? 0 : '999px', background: MET && !kucuk ? 'transparent' : KOYU ? (durum === 'bos' ? 'hsl(var(--text-on-dark) / 0.12)' : 'hsl(var(--surface-card))') : durum === 'secili' ? 'hsl(var(--primary-navy))' : durum === 'sabit' ? 'hsl(var(--primary-navy) / 0.82)' : kucuk ? 'transparent' : 'hsl(var(--surface-card))', boxShadow: (MET || KOYU) && !kucuk ? 'none' : durum === 'bos' && !kucuk ? '0 1px 0 hsl(var(--primary-navy) / 0.12), 0 4px 14px hsl(var(--primary-navy) / 0.08)' : 'none', borderBottom: MET && !kucuk ? (durum === 'bos' ? '3px dotted hsl(var(--border-control))' : '3px solid hsl(var(--primary-navy) / 0.4)') : undefined, color: MET && !kucuk ? (durum === 'bos' ? 'hsl(var(--text-body))' : 'hsl(var(--primary-navy))') : KOYU ? (durum === 'bos' ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))') : durum === 'bos' ? (kucuk ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))') : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: kucuk ? 'var(--size-body-small)' : MET ? 'inherit' : (mobil ? '0.82em' : '0.86em'), fontWeight: kucuk ? 600 : 'inherit', lineHeight: 1, whiteSpace: 'nowrap', verticalAlign: 'middle', cursor: durum === 'sabit' ? 'default' : 'pointer', transition: 'box-shadow var(--hareket-hizli) var(--hareket-egri)' }}>{kucuk ? <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span> : null /* 11-06 denetim: 36 px çip, basma alanı 44 */}{kucuk && durum === 'bos' ? '+ ' : null}{etiket}{durum === 'sabit' ? null : ok}</button>
  );
  const seciliIs = secim.t === 'is' ? isler.find((x) => x.id === secim.id) : null;
  const ilkAd = secim.t === 'is' ? (seciliIs ? seciliIs.ad : undefined) : secim.t === 'ihtiyac' ? ihtiyaclar.find((x) => x.id === secim.id)?.ad : secim.t === 'sorun' ? M('ds.bul-sorunu', { s: sorunlar.find((x) => x.id === secim.id)?.ad || '' }) : M('ds.bul-bos-ilk');
  const K1 = sorular.filter((q) => q.kat === 1), K2 = sorular.filter((q) => q.kat === 2), son1 = K1.length ? K1[K1.length - 1] : null;
  const qBos = (q: ProductFinderSoru, ek?: string) => <span key={q.id} style={{ position: 'relative', display: 'inline-block', whiteSpace: 'nowrap' }}>{q.sabit ? bosD(q.id, q.sabitAd, 'sabit', () => {}) : bosD(q.id, q.deger != null ? q.degerAd : q.ad, q.deger != null ? 'secili' : 'bos', null, q.secenekler.length, q.kat === 2)}{q.son && q.kat === 1 ? ' ' + q.son : ''}{typeof ek === 'string' && ek ? <span style={{ marginLeft: '-2px' }}>{ek}</span> : null}{pencere(q.id, qListe(q))}</span>;
  const cumle = (
    <p style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: MET ? (mobil ? 'var(--size-bul-metin-mobil)' : 'var(--size-bul-metin)') : mobil ? 'var(--size-bul-cumle-mobil)' : (KOYU ? 'var(--size-bul-cumle-koyu)' : 'var(--size-bul-cumle)'), fontWeight: MET ? 700 : 600, lineHeight: MET ? 1.4 : mobil ? 2 : 1.95, letterSpacing: MET ? '-0.025em' : '-0.01em', color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', textWrap: 'pretty', maxWidth: MET ? '26ch' : undefined }}>
      {M('ds.bul-bas') ? M('ds.bul-bas') + ' ' : null}<span style={{ position: 'relative', display: 'inline-block' }}>{bosD('ilk', ilkAd, secim.t ? 'secili' : 'bos', null, isler.length + sorunlar.length)}{pencere('ilk', ilkListe, '620px')}</span>{M('ds.bul-icin') ? ' ' + M('ds.bul-icin') + ' ' : ' '}
      {K1.map((q, i) => <React.Fragment key={q.id}>{i ? ' ' : null}{qBos(q, i < K1.length - 1 ? ',' : '')}</React.Fragment>)}{son1 && !son1.son && M('ds.bul-kurulacak') ? ' ' + M('ds.bul-kurulacak') : null}{K1.length ? ' ' : null}<span style={{ whiteSpace: 'nowrap' }}>{MET ? M('ds.bul-son-baslik') : M('ds.bul-son')}</span>
    </p>
  );
  const teknik = K2.length ? (mobil
    ? <div><button data-ds-ozel="ozel" type="button" onClick={() => setAc('tek')} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{M('ds.bul-teknik')}{K2.some((q) => q.deger != null) ? ' (' + K2.filter((q) => q.deger != null).length + ')' : ''}{ok}</button></div>
    : <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', fontSize: 'var(--size-body-small)', color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-body))' }}><span style={{ whiteSpace: 'nowrap', marginRight: 'var(--bosluk-4)' }}>{M('ds.bul-ekle')}</span>{K2.map((q) => qBos(q))}</div>) : null;
  /* Hızlı seçim (Recep 10-31 · öneri a): fotoğraflı tek şerit, yana kayar, oklar ScrollArrows; kart: tür fotoğrafı · iş adı · grup · model sayısı */
  const gAd: Record<string, string> = {}; gruplar.forEach((g) => { gAd[g.id] = g.ad; });
  const hKart = (x: ProductFinderIs) => { const on = secim.t === 'is' && secim.id === x.id; return (
    <KartEtiketi key={x.id} href={x.href} role="option" aria-selected={on} title={x.alt || undefined} onClick={() => isSec(x.id)} onMouseEnter={(e) => { if (!on) e.currentTarget.style.borderColor = 'hsl(var(--primary-navy))'; }} onMouseLeave={(e) => { if (!on) e.currentTarget.style.borderColor = 'hsl(var(--border-hairline))'; }} style={{ flex: 'none', width: mobil ? '220px' : '236px', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: on ? '7px 11px 7px 7px' : '8px 12px 8px 8px', border: (on ? 2 : 1) + 'px solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), borderRadius: 'var(--radius-kart)', background: on ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-card))', textAlign: 'left', font: 'inherit', color: 'hsl(var(--text-strong))', cursor: 'pointer', scrollSnapAlign: 'start', transition: 'border-color var(--hareket-hizli) var(--hareket-egri)' }}>
      <span style={{ flex: 'none', width: '56px', height: '56px', borderRadius: 'var(--radius-kucuk, 10px)', background: on ? 'hsl(var(--surface-card))' : 'hsl(var(--surface-subtle))', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{x.foto ? <MedyaImg src={x.foto} alt="" loading="lazy" style={{ width: '86%', height: '86%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}><b style={{ fontSize: 'var(--size-body-small)', fontWeight: 700, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', color: on ? 'hsl(var(--primary-navy))' : 'inherit' }}>{x.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[gruplar.length > 1 && gAd[x.grup] ? gAd[x.grup] : null, x.n === undefined ? null : M('ds.bul-n-model', { n: x.n })].filter((p) => p !== null).join(' · ')}</span></span>
    </KartEtiketi>); };
  const hR = React.useRef<HTMLDivElement>(null), kay = (y: number) => { const e = hR.current; if (e) e.scrollBy({ left: y * Math.max(240, e.clientWidth * 0.8), behavior: 'smooth' }); };
  const hizliSatir = hizli.length ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', paddingTop: 'var(--bosluk-14)', borderTop: 'var(--cizgi-ince) solid ' + (KOYU ? 'hsl(var(--text-on-dark) / 0.18)' : 'hsl(var(--primary-navy) / 0.12)'), minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 700, color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))' }}>{M('ds.bul-hizli')}</span>{mobil ? null : <ScrollArrows onOnceki={() => kay(-1)} onSonraki={() => kay(1)} oncekiEtiket={M('t.onceki')} sonrakiEtiket={M('t.sonraki')} />}</div>
      <div ref={hR} role="listbox" aria-label={M('ds.bul-hizli')} style={{ display: 'flex', gap: 'var(--bosluk-10)', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', margin: mobil ? '0 calc(-1 * var(--bosluk-16))' : 0, padding: mobil ? '2px var(--bosluk-16)' : '2px 0' }}>{hizli.map(hKart)}</div>
    </div>
  ) : null;
  const ozet = (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)', paddingTop: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid ' + (KOYU ? 'hsl(var(--text-on-dark) / 0.18)' : 'hsl(var(--primary-navy) / 0.14)'), fontSize: 'var(--size-body-small)', lineHeight: 1.4, color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-body))' }}>
      {sonuc ? <><span role="status" style={{ whiteSpace: 'nowrap' }}><b style={{ color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))' }}>{M('ds.bul-sonuc', { n: sonuc.n, t: sonuc.turN })}</b></span><button data-ds-ozel="baglanti" type="button" onClick={() => { yaz({}); setAc(null); }} style={{ minHeight: '40px', padding: 0, border: 0, background: 'transparent', font: 'inherit', fontWeight: 600, color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{M('t.temizle')}</button>{mekan ? <a href={mekan.href || '#'} onClick={mekan.onClick} style={{ marginLeft: 'auto', fontWeight: 600, color: KOYU ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{M('ds.bul-mekan', { m: mekan.ad })}</a> : null}</> : <span>{M('ds.bul-ipucu')}</span>}
    </div>
  );
  const mPanel = mobil && ac ? (() => { const q = sorular.find((y) => y.id === ac); const bas = ac === 'ilk' ? M('ds.bul-bos-ilk') : ac === 'tek' ? M('ds.bul-teknik') : q ? q.ad : ''; return (
    <Panel acik mobil onKapat={() => setAc(null)} baslik={bas} metin={metin}>
      {ac === 'ilk' ? ilkListe : ac === 'tek' ? K2.map((y) => <div key={y.id} style={{ display: 'flex', flexDirection: 'column', paddingBottom: 'var(--bosluk-8)' }}>{grupBas(y.ad)}{qListe(y)}</div>) : q ? qListe(q) : null}
    </Panel>); })() : null;
  /* —— GEÇİCİ görünüm denemeleri (gorunum 1–7; 8 aşağıdaki ana dönüş) · Recep 10-31 · karar sonrası silinir —— */
  const sayi = sonuc ? sonuc.n : adet;
  const kart0: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-14)' : 'var(--bosluk-16)', padding: mobil ? 'var(--bosluk-18) var(--bosluk-16)' : 'var(--bosluk-24) var(--bosluk-28)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart-buyuk)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, position: 'relative', ...style };
  const mono: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' };
  const sonuca = () => { try { const kk = kR.current; if (!kk) return; const W = window as VhPencere; const h = kk.nextElementSibling; if (h && W.VHBolumeKaydir) { W.VHBolumeKaydir(h); return; } const b = kk.getBoundingClientRect().bottom + window.scrollY; window.scrollTo({ top: b - 80, behavior: 'smooth' }); } catch { /* kaydırma yapılamadıysa sessiz geç (arşivle aynı) */ } } /* 11-28 TSR-94 sınıfı: sabit 80 px pay yerine ortak yardımcı (yapışık bandı ölçer, iç kayan kapta da çalışır) */;
  const temizle = () => { yaz({}); setAc(null); setAtla({}); };
  const kalanQ = K1.filter((q) => !q.sabit);
  const tekPencere = pencere('tek', <>{K2.map((y) => <div key={y.id} style={{ paddingBottom: 'var(--bosluk-6)' }}>{grupBas(y.ad)}{qListe(y)}</div>)}</>, '320px');
  const segDeger = (k: string): string | null | undefined => (k === 'ilk' ? (secim.t ? ilkAd : null) : (() => { const q = sorular.find((y) => y.id === k); return q ? (q.sabit ? q.sabitAd : q.deger != null ? q.degerAd : null) : null; })());
  const segAd = (k: string) => M('ds.bul-e-' + k);
  const segBos = (k: string) => (k === 'ilk' ? M('ds.bul-bos-ilk') : sorular.find((y) => y.id === k)?.ad);
  const linkB = (ad: string, onClick: () => void) => <button data-ds-ozel="ozel" type="button" onClick={onClick} style={{ minHeight: '40px', padding: 0, border: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{ad}</button>;
  if (G === '1') return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ ...kart0, display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'minmax(0,1fr) 190px', gap: 0, padding: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-28) var(--bosluk-32)', minWidth: 0 }}>{cumle}{teknik}{sonuc ? ozet : null}{hizliSatir}</div>
      <div style={{ display: 'flex', flexDirection: mobil ? 'row' : 'column', alignItems: mobil ? 'baseline' : 'flex-start', justifyContent: 'center', gap: '6px', padding: 'var(--bosluk-24)', borderLeft: mobil ? 0 : 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderTop: mobil ? 'var(--cizgi-ince) solid hsl(var(--border-hairline))' : 0, background: 'hsl(var(--surface-page))', borderRadius: mobil ? '0 0 var(--radius-kart-buyuk) var(--radius-kart-buyuk)' : '0 var(--radius-kart-buyuk) var(--radius-kart-buyuk) 0' }}>
        <b style={{ fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-bul-sayi-mobil)' : 'var(--size-bul-sayi)', lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{sayi}</b><span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{sonuc ? M('ds.bul-model') : M('ds.bul-arasindan')}</span>
      </div>{mPanel}
    </section>
  );
  if (G === '2') return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }}>
      <div style={{ ...(mobil ? { display: 'grid', gridTemplateColumns: 'minmax(0,1fr)' } : { display: 'flex', flexWrap: 'wrap' } /* URN-422 (1): 768'de dört adım tek satıra sığmıyordu ("NE/İŞ/YAPACAK" tek sözcük satırı); sığmazsa adımlar ikinci satıra iner, 1366'da tek satır */), alignItems: 'center', minHeight: '90px' /* GR-31 (kabul 22 Ara): canlı prototipte çubuk 90 yüksek (düğme tepesi +13, çipler +102; bundle.js'te 76); yalnız masaüstünde etkili, telefonda içerik zaten daha uzun */, padding: '6px', borderRadius: mobil ? '22px' : '999px', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: '0 6px 20px hsl(var(--primary-navy) / 0.06)' }}>
        {['ilk'].concat(K1.map((q) => q.id)).map((k, i) => { const v = segDeger(k), on = ac === k, q = sorular.find((y) => y.id === k), sabit = !!(q && q.sabit), dolu = !!v; return (
          <span key={k} style={{ position: 'relative', minWidth: 0, display: 'flex', alignItems: 'center', ...(mobil ? {} : { flex: '1 1 200px' }) }}><button data-ds-ozel="ozel" type="button" onClick={() => { if (sabit) return; setAc(on ? null : k); }} onMouseEnter={(e) => { if (!on && !sabit) e.currentTarget.style.background = 'hsl(var(--surface-subtle))'; }} onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = 'transparent'; }} title={sabit ? M('ds.bul-sabit-not') : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', width: '100%', minWidth: 0, height: '64px', padding: '0 var(--bosluk-16) 0 var(--bosluk-12)', border: 0, borderLeft: i && !mobil && !on ? 'var(--cizgi-ince) solid hsl(var(--border-hairline))' : 0, borderRadius: mobil ? '16px' : '999px', background: on ? 'hsl(var(--p2-tint))' : 'transparent', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: sabit ? 'default' : 'pointer', transition: 'background var(--hareket-hizli) var(--hareket-egri)' }}>
            <span aria-hidden="true" style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '50%', background: dolu ? 'hsl(var(--primary-navy))' : on ? 'hsl(var(--surface-card))' : 'hsl(var(--p2-tint))', color: dolu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', fontSize: 'var(--size-caption)', fontWeight: 700 }}>{dolu ? '✓' : i + 1}</span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}><span style={{ ...mono, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: dolu ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))' }}>{segAd(k)}</span><span style={{ fontSize: 'var(--size-body)', fontWeight: dolu ? 700 : 500, color: dolu ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v || M('ds.bul-ip-' + k)}</span></span>
            {dolu && !sabit ? null : sabit ? null : <span style={{ marginLeft: 'auto', color: 'hsl(var(--text-body))', display: 'inline-flex' }}>{ok}</span>}
          </button>{dolu && !sabit ? <button type="button" data-vh-kapat="" aria-label={M('t.temizle') + ' · ' + segAd(k)} onClick={() => (k === 'ilk' ? temizle() : cevap(k, null))} onMouseEnter={() => setSilU(k)} onMouseLeave={() => setSilU(null)} onFocus={() => setSilU(k)} onBlur={() => setSilU(null)} style={{ position: 'absolute', left: 'var(--bosluk-12)', top: '50%', transform: 'translateY(-50%)', width: '32px', height: '32px', display: 'grid', placeItems: 'center', border: 0, padding: 0, borderRadius: '50%', background: silU === k ? 'hsl(var(--action-terracotta-deep) / 0.12)' : 'hsl(var(--primary-navy))', color: silU === k ? 'hsl(var(--action-terracotta-deep))' : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span><span aria-hidden="true">{silU === k ? '✕' : '✓'}</span>{mobil && silU !== k ? <span aria-hidden="true" style={{ position: 'absolute', right: '-3px', top: '-3px', width: '14px', height: '14px', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'hsl(var(--surface-card))', color: 'hsl(var(--action-terracotta-deep))', fontSize: '9px', lineHeight: 1, boxShadow: '0 0 0 1px hsl(var(--border-hairline))' }}>{'✕'}</span> : null}</button> : null /* 11-24 Recep seçim A (surec/secenek-bulucu-sil-2026-11-24.html): ✓ üstüne gelince/odakta kiremit ✕, basınca seçim silinir; sağdaki ayrı ✕ kalktı. Telefonda ✓ köşesinde küçük ✕ izi (üstüne gelme yok). Basma alanı 44 (görünmez katman). */}{k === 'ilk' ? pencere('ilk', ilkListe, '620px') : q ? pencere(k, qListe(q)) : null}</span>); })}
        <button data-ds-ozel="ozel" type="button" onClick={sonuca} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '10px', height: '64px', padding: '0 var(--bosluk-24)', border: 0, borderRadius: '999px', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }}><b style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '44px', height: '36px', padding: '0 10px', borderRadius: '999px', background: 'hsl(var(--text-on-dark) / 0.16)', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h4)', fontVariantNumeric: 'tabular-nums' }}>{sayi}</b>{M('ds.bul-goster')}</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)', padding: mobil ? 0 : '0 var(--bosluk-24)' }}>{teknik}{sonuc ? linkB(M('t.temizle'), temizle) : null}{mekan && sonuc ? <a href={mekan.href || '#'} onClick={mekan.onClick} style={{ marginLeft: 'auto', fontSize: 'var(--size-body-small)', fontWeight: 600, textDecoration: 'none' }}>{M('ds.bul-mekan', { m: mekan.ad })}</a> : null}</div><div style={{ padding: mobil ? 0 : '0 var(--bosluk-24)' }}>{hizliSatir}</div>{mPanel}
    </section>
  );
  if (G === '3') {
    const adim = !secim.t ? 'ilk' : kalanQ.find((q) => q.deger == null && !atla[q.id])?.id || null, top = 1 + kalanQ.length, no = adim === 'ilk' ? 1 : adim ? 2 + kalanQ.findIndex((q) => q.id === adim) : top + 1;
    const kartB = (key: string, ad: string, alt: string, foto: string | null | undefined, onClick: () => void) => <button data-ds-ozel="ozel" key={key} type="button" onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: '64px', padding: '10px 14px', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--primary-navy))'; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--border-hairline))'; }}>{foto !== undefined ? <span style={{ flex: 'none', width: '44px', height: '44px', borderRadius: '12px', background: 'hsl(var(--surface-subtle))', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{foto ? <MedyaImg src={foto} alt="" style={{ width: '84%', height: '84%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</span> : null}<span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 'var(--size-body)', lineHeight: 1.25 }}>{ad}</b>{alt ? <small style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{alt}</small> : null}</span></button>;
    const qA = adim && adim !== 'ilk' ? sorular.find((y) => y.id === adim) : null;
    const rozet = (k: string, ad: string | null | undefined, sil?: (() => void) | null) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', height: '36px', padding: '0 6px 0 14px', borderRadius: '999px', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{ad}{sil ? <button data-vh-kapat="" type="button" aria-label={M('t.temizle')} onClick={sil} style={{ width: '26px', height: '26px', border: 0, borderRadius: '50%', background: 'hsl(var(--text-on-dark) / 0.18)', color: 'inherit', cursor: 'pointer' }}>✕</button> : null}</span>;
    const baslik3 = adim === 'ilk' ? (ust || M('ds.bul-is-b')) : qA ? qA.ad.charAt(0).toLocaleUpperCase('tr') + qA.ad.slice(1) + '?' : M('ds.bul-hazir');
    return (
      <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={kart0}>
        {secim.t ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-editorial)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{rozet('ilk', ilkAd, temizle)}{M('ds.bul-icin')}{K1.filter((q) => q.sabit || q.deger != null).map((q) => rozet(q.id, q.sabit ? q.sabitAd : q.degerAd, q.sabit ? null : () => cevap(q.id, null)))}</div> : null}
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-16)', flexWrap: 'wrap' }}><h3 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-bul-baslik-mobil)' : 'var(--size-bul-baslik)', letterSpacing: '-0.015em' }}>{baslik3}</h3><span style={{ display: 'flex', alignItems: 'center', gap: '6px', ...mono, fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{Array.from({ length: top }).map((_, i) => <em key={i} style={{ display: 'inline-block', width: '28px', height: '4px', borderRadius: '2px', background: i < no ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))' }}></em>)}{Math.min(no, top)} / {top}</span></div>
        {adim === 'ilk' ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(' + (mobil ? '150px' : '220px') + ', 1fr))', gap: 'var(--bosluk-10)' }}>{isler.slice().sort((a, b) => (b.n ?? 0) - (a.n ?? 0)).slice(0, 8).map((x) => kartB(x.id, x.ad, x.n === undefined ? '' : M('ds.bul-n-model', { n: x.n }),x.foto || null, () => isSec(x.id)))}</div> : null}
        {qA ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 'var(--bosluk-10)' }}>{qA.secenekler.map((o) => kartB(o.id, o.ad, M('ds.bul-n-model', { n: o.n }), undefined, () => cevap(qA.id, o.id)))}{kartB('-', M('ds.bul-fark'), '', undefined, () => setAtla({ ...atla, [qA.id]: true }))}</div> : null}
        {!adim ? teknik : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', paddingTop: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{adim === 'ilk' ? <span style={{ position: 'relative' }}>{linkB(M('ds.bul-tum-is', { n: isler.length }), () => setAc(ac === 'ilk' ? null : 'ilk'))}{pencere('ilk', ilkListe, '620px')}</span> : <b style={{ color: 'hsl(var(--text-strong))' }}>{M('ds.bul-n-model', { n: sayi ?? 0 })}</b>}{secim.t ? linkB(M('t.temizle'), temizle) : null}</div>{mPanel}
      </section>
    );
  }
  if (G === '4') { const v = vitrin[vi % Math.max(1, vitrin.length)]; return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ ...kart0, display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'minmax(0,1fr) 280px', alignItems: 'center', gap: 'var(--bosluk-24)', padding: mobil ? 'var(--bosluk-20) var(--bosluk-16)' : 'var(--bosluk-32) var(--bosluk-40)', background: 'hsl(var(--primary-navy))', border: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 }}>{cumle}{teknik}{ozet}{hizliSatir}</div>
      {!mobil && v ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', color: 'hsl(var(--text-on-dark))' }}><div style={{ width: '220px', height: '220px', borderRadius: '50%', background: 'hsl(var(--surface-card))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{v.foto ? <MedyaImg src={v.foto} alt="" style={{ width: '70%', height: '70%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</div><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, textAlign: 'center' }}>{v.ad}</span><span style={{ fontSize: 'var(--size-caption)', opacity: 0.8 }}>{M('ds.bul-n-model', { n: v.n })}</span><span style={{ display: 'flex', gap: '6px' }}>{vitrin.map((_, i) => <em key={i} style={{ width: i === vi % vitrin.length ? '18px' : '6px', height: '6px', borderRadius: '3px', background: i === vi % vitrin.length ? 'hsl(var(--surface-card))' : 'hsl(var(--text-on-dark) / 0.35)' }}></em>)}</span></div> : null}{mPanel}
    </section>); }
  if (G === '5') return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }}>{cumle}{teknik}{ozet}{hizliSatir}{mPanel}</section>
  );
  if (G === '6') { const K2s = K2.filter((q) => q.deger != null); const dg = (on: boolean, sabit: boolean): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', gap: '8px', height: '44px', padding: '0 14px', border: on ? 0 : 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-kucuk, 12px)', background: sabit ? 'hsl(var(--primary-navy) / 0.82)' : on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: sabit ? 'hsl(var(--text-on-dark))' : on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-body)', fontWeight: 600, whiteSpace: 'nowrap', cursor: sabit ? 'default' : 'pointer' }); return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ ...kart0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', padding: '10px' }}>
      {['ilk'].concat(K1.map((q) => q.id)).map((k) => { const v = segDeger(k), q = sorular.find((y) => y.id === k), sabit = !!(q && q.sabit); return <span key={k} style={{ position: 'relative' }}><button data-ds-ozel="ozel" type="button" onClick={() => { if (!sabit) setAc(ac === k ? null : k); }} style={dg(!!v, sabit)}><small style={{ ...mono, opacity: 0.75 }}>{segAd(k)}</small>{v || segBos(k)}{sabit ? null : ok}</button>{k === 'ilk' ? pencere('ilk', ilkListe, '620px') : q ? pencere(k, qListe(q)) : null}</span>; })}
      <span style={{ width: '1px', height: '28px', margin: '0 4px', background: 'hsl(var(--border-hairline))' }}></span>
      {K2s.map((q) => <button data-vh-kapat="" key={q.id} type="button" onClick={() => cevap(q.id, null)} style={dg(true, false)}><small style={{ ...mono, opacity: 0.75 }}>{q.ad}</small>{q.degerAd} ✕</button>)}
      {K2.length ? <span style={{ position: 'relative' }}>{linkB('+ ' + M('ds.bul-teknik'), () => setAc(ac === 'tek' ? null : 'tek'))}{mobil ? null : tekPencere}</span> : null}
      <span style={{ marginLeft: 'auto', padding: '0 8px', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}><b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h4)', color: 'hsl(var(--text-strong))' }}>{sayi}</b> {M('ds.bul-model')}{sonuc ? <> · {linkB(M('t.temizle'), temizle)}</> : null}</span>{mPanel}
    </section>); }
  if (G === '7') { const sec7 = isler.slice().sort((a, b) => (b.n ?? 0) - (a.n ?? 0)).slice(0, 6); return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={kart0}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-12)', flexWrap: 'wrap' }}><b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-panel-baslik)' }}>{ust || M('ds.bul-is-b')}</b><span style={{ position: 'relative' }}>{linkB(M('ds.bul-tum-is', { n: isler.length }), () => setAc(ac === 'ilk' ? null : 'ilk'))}{pencere('ilk', ilkListe, '620px')}</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + (mobil ? 3 : 6) + ', minmax(0,1fr))', gap: 'var(--bosluk-10)' }}>{sec7.map((x) => { const on = secim.t === 'is' && secim.id === x.id; return <button data-ds-ozel="ozel" key={x.id} type="button" onClick={() => isSec(x.id)} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: on ? '9px' : '10px', border: (on ? 2 : 1) + 'px solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), borderRadius: 'var(--radius-kart)', background: on ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-card))', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' }}><span style={{ aspectRatio: '1 / 1', borderRadius: '12px', background: on ? 'hsl(var(--surface-card))' : 'hsl(var(--surface-subtle))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{x.foto ? <MedyaImg src={x.foto} alt="" style={{ width: '72%', height: '72%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</span><b style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.25 }}>{x.ad}</b><small style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{x.n === undefined ? null : M('ds.bul-n-model', { n: x.n })}</small></button>; })}</div>
      {secim.t ? <>{cumle}{teknik}{ozet}</> : null}{mPanel}
    </section>); }
  return (
    <section ref={kR} aria-label={ust || M('ds.bul-is-b')} style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-14)' : 'var(--bosluk-16)', padding: mobil ? 'var(--bosluk-18) var(--bosluk-16)' : 'var(--bosluk-28) var(--bosluk-32)', background: 'hsl(var(--p2-tint))', border: 0, borderRadius: 'var(--radius-kart-buyuk)' /* öneri 8: temanın açık tonu, kenarlıksız */, fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }}>
      {cumle}{teknik}{ozet}{hizliSatir}{mPanel}
    </section>
  );
}
