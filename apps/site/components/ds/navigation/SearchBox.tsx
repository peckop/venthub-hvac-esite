'use client'

import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../button/Button';
import { MedyaImg } from '../photo/MedyaImg';
import { LevelIcon } from '../hierarchy/LevelIcon';

/* SearchBox — katalog araması (kart-dili-kararlar 10-24 · Kart Dili Akış v2 3a). Sonuçlar gruplu: ürün grubu · ürün türü · ürün ailesi · seri · model.
 * Kutu: 44 px, oval, surface-subtle, açıkken 1 px petrol kenar; ⌕ 18 · yazı 15 · "×" temizle 32 (eksi kenarla 44 hedef).
 * En az 2 harfte açılır: altında beyaz, 16 px köşeli, gölgeli liste (en çok 440 px, kaydırılır). İsteğe bağlı kapsam çipleri ("X içinde" / "Bütün katalogda").
 * Grup başlığı: simge 16 + ad (12/600, 0,06em, büyük harf, petrol) + "· n" (fazlası varsa). Satır 52 px: 44×40 foto sahnesi · ad 14/700 + alt 12 (tek satır, kesilir) · sağda 12/600 petrol (tür ya da fiyat).
 * Mobil: header'da yalnız ⌕ (44); basınca tam ekran: "‹" geri + kutu, altında ipucu ya da sonuçlar. */
export interface SearchBoxSonuc {
  ad: string;
  /** "VRT-17170 · Lineo Quiet" ya da "Fanlar · 43 model". */
  alt?: string;
  /** Sağda: "Ürün türü", "Ürün" ya da satış kipinde fiyat. */
  sag?: string;
  foto?: string | null;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  /** Vurgulu satır (surface-subtle + 1 px petrol): sorguda rakam varsa ilk model (#16 B-3). */
  vurgu?: boolean;
}
export interface SearchBoxGrup {
  seviye: 'urun-grubu' | 'urun-turu' | 'urun-ailesi' | 'seri' | 'model';
  /** "Ürün grupları", "Ürün türleri", "Seriler", "Ürünler", "Modeller". */
  ad: string;
  sonuclar: SearchBoxSonuc[];
  /** Gösterilecek en çok satır (model 6, diğerleri 4). */
  sinir?: number;
}
export interface SearchBoxProps {
  /** Mobil: ⌕ yerine header'da logo ile aynı satırda geniş arama kutusu (ana sayfa · mobil dil 8B); basınca tam ekran arama. */
  genisKutu?: boolean;
  deger?: string;
  onDeger?: (q: string) => void;
  /** Yazarken onDeger kaç ms sonra çağrılır (kutu anında güncellenir). Varsayılan 30 (#16 F-4). */
  gecikme?: number;
  /** Kutu boşken sağda ek arama yolları (sesle, tara). Yazınca yerine × gelir. */
  eylemler?: Array<{ ad: string; simge: React.ReactNode; onClick: () => void }>;
  /** Sıra verildiği gibi çizilir. */
  gruplar?: SearchBoxGrup[];
  /** #16 B-1: sorgu bir ürün türüyle tam/baştan eşleşirse en üstte tek vurgulu satır (Enter açar) + altında o türün serileri (en çok 4). */
  dogrudan?: SearchBoxSonuc & { seriler?: SearchBoxSonuc[] };
  /** 10-28: yazı yokken "Son aramalar" çipleri (en çok 6; basınca sorgu kutuya yazılır). Açılan sonuçla sorgu onKaydet'e gider. Boş kutuda ayrıca bos.gruplar çip olarak çizilir. */
  sonAramalar?: { liste: string[]; onKaydet?: (q: string) => void; onTemizle?: () => void };
  /** #16 C-1: yazı yokken "Son baktıklarınız" (en çok 3). */
  sonBakilan?: SearchBoxSonuc[];
  /** #16 F-1: sonuçsuz hâlde en üstte "Bunu mu demek istediniz: {ad}?" (çağıran ds.arama-bunu-mu ile yazar); basınca öneriyi uygular. */
  bunuMu?: { metin: string; onClick?: (e: React.MouseEvent) => void };
  /** #16 F-2: sonuçların üstünde tek satır not (gevşetme: ds.arama-gevsek). */
  uyari?: string;
  /** #16 C-2: eşleşme yokken grup çipleri + teklif. Başlık ds.arama-yok-baslik ({q}), ds.arama-yok-yazim, ds.arama-yok-gruplar, ds.arama-yok-teklif. */
  bos?: { gruplar?: Array<{ ad: string; onClick?: (e: React.MouseEvent) => void }>; onTeklif?: (e: React.MouseEvent) => void };
  /** Eksik Sayfalar (2): sonuçların altında "tüm sonuçlar" satırı (arama sayfası; ds.arama-tum-sonuclar). Klavyede son satır; sonuçsuz hâlde çizilmez. */
  tumSonuc?: { metin: string; href?: string; onClick?: (e: React.MouseEvent) => void };
  /** "Kanal Tipi Fanlar içinde" / "Bütün katalogda". */
  kapsam?: { secili: string; secenekler: Array<{ deger: string; ad: string }>; onSec?: (d: string) => void };
  mobil?: boolean;
  acik?: boolean;
  onAcik?: (a: boolean) => void;
  /** Sonuç verisi henüz yok: yazılan sorguda "sonuç yok" hâli çizilmez (yanlış beyan olurdu). */
  veriYok?: boolean;
  /** Boş kutuda sırayla gösterilen örnek aramalar (yer tutucu; 2,8 sn). */
  ornekler?: string[];
  yerTutucu?: string;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
const Bul = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'hsl(var(--text-body))', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg>;
/* İş emri #16 (Recep 10-25): satır türleri ve boş hâller. Eşleştirme çağıranda (VHKatalog.ara); bileşen sıra ve klavyeyi yönetir.
 * dogrudan: sorgu bir ürün türü adıyla tam/baştan eşleşince en üstte tek vurgulu satır (surface-subtle + 1 px petrol, sağda →) + altında o türün serileri.
 * sonuc.vurgu: vurgulu satır (sorguda rakam varsa ilk model). sonBakilan: yazı yokken gösterilir (yalnız geçmiş varsa). bos: eşleşme yokken grup çipleri + teklif.
 * Klavye: ↑/↓ satır seçer; Enter seçili satırı açar (seçim yoksa ilk satır); Tab ilk öneriyi seçer; Esc kapatır. Seçili satır yeni sonuç gelince anahtarıyla korunur. */
/** Klavye gezintisinin düz satır listesi: anahtar + satır. */
interface DuzSatir { k: string; r: SearchBoxSonuc }
export function SearchBox({ genisKutu = false, deger, onDeger, gruplar = [], dogrudan, sonBakilan = [], sonAramalar, bos, bunuMu, uyari, kapsam, tumSonuc, mobil = false, acik, onAcik, veriYok = false, yerTutucu, ornekler, metin, dil = 'TR', gecikme = 30, eylemler = [], style }: SearchBoxProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [icQ, setIcQ] = React.useState('');
  const [icA, setIcA] = React.useState(false);
  const q = deger ?? icQ, A = acik ?? icA;
  /* Telefon penceresi: kaydırınca transform alan başlık sarmalının içinde kalırsa sarmal boyuna iner ve alt çubuğun altında
     kalır. Yeni site kabuğunda ([data-kabuk]) köke taşınır; açıkken gövde kaydırması kilitlenir. */
  const [tasimaYeri, setTasimaYeri] = React.useState<Element | null>(null);
  const isaret = React.useCallback((el: HTMLSpanElement | null) => { if (el) setTasimaYeri(el.closest('[data-kabuk]')); }, []);
  React.useEffect(() => {
    if (!mobil || !A) return;
    const onceki = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = onceki; };
  }, [mobil, A]);
  /* #16 F-4: yazı kutuda anında, onDeger (eşleştirme) gecikme ms sonra; temizle anında. Bütün aramalar bu parçadan geçtiği için tek yer. */
  const [yazi, setYazi] = React.useState<string | null>(null), zm = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(zm.current), []);
  const koyQ = (v: string, hemen?: boolean) => { clearTimeout(zm.current); const f = () => { setYazi(null); if (deger === undefined) setIcQ(v); onDeger?.(v); }; if (hemen || !(gecikme > 0)) f(); else { setYazi(v); zm.current = setTimeout(f, gecikme); } };
  const koyA = React.useCallback((v: boolean) => { if (acik === undefined) setIcA(v); onAcik?.(v); }, [acik, onAcik]);
  const kok = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { if (!A || mobil) return; const f = (e: Event) => { if (kok.current && !kok.current.contains(e.target as Node)) koyA(false); }; document.addEventListener('mousedown', f); document.addEventListener('focusin', f); return () => { document.removeEventListener('mousedown', f); document.removeEventListener('focusin', f); }; }, [A, mobil, koyA]); /* 11-20 OPS ek3 5: odak (Tab) aramanın dışına çıkınca panel kapanır; üst şeritteki öteki bağlantıları örtmez */
  const [oi, setOi] = React.useState(-1); /* Recep 10-30: boş ve kapalı kutuda yer tutucu sırayla örnek gösterir (önce açıklama, sonra örnekler); hareketi azalt'ta dönmez */
  const ornekN = ornekler ? ornekler.length : 0;
  React.useEffect(() => { if (!ornekN) return; if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t = setInterval(() => setOi((i) => (i + 1 >= ornekN ? -1 : i + 1)), 2800); return () => clearInterval(t); }, [ornekN]);
  const ph0 = yerTutucu ?? (mobil ? M('ds.arama-ph-kisa') : M('ds.arama-ph')), ph = ornekler && oi >= 0 && ornekler[oi] ? ornekler[oi] : ph0;
  const yeter = q.trim().length >= 2, dolu = gruplar.filter((g) => (g.sonuclar || []).length), bosQ = !q.trim();
  const [sec, setSec] = React.useState<string | null>(null);
  const duz: DuzSatir[] = [];
  if (yeter && dogrudan) { duz.push({ k: 'd:' + dogrudan.ad, r: dogrudan }); (dogrudan.seriler || []).forEach((r) => duz.push({ k: 'ds:' + r.ad, r })); }
  if (yeter) dolu.forEach((g) => { const lim = g.sinir ?? (g.seviye === 'model' ? 6 : 4); g.sonuclar.slice(0, lim).forEach((r) => duz.push({ k: g.seviye + ':' + r.ad, r })); });
  if (bosQ) sonBakilan.forEach((r) => duz.push({ k: 'son:' + r.ad, r }));
  const tumVar = !!tumSonuc && yeter && (dolu.length > 0 || !!dogrudan); /* Eksik Sayfalar (2): 'tüm sonuçlar' arama sayfasını açar; klavyede son satır */
  if (tumSonuc && tumVar) duz.push({ k: 'tum:', r: { ad: tumSonuc.metin, onClick: tumSonuc.onClick } });
  const secI0 = duz.findIndex((x) => x.k === sec), vI = secI0 >= 0 ? -1 : yeter && dogrudan ? 0 : duz.findIndex((x) => x.r && x.r.vurgu), secI = secI0 >= 0 ? secI0 : vI; /* 11-21 OPS ek5 9: vurgulu satır = seçili satır (aria-activedescendant, aria-selected, Enter ona gider); ok tuşuyla başka satır seçilince vurgu ondan kalkar (iki satır birden vurgulu kalmaz) */
  const kaydet = () => { if (yeter && sonAramalar && sonAramalar.onKaydet) sonAramalar.onKaydet(q.trim()); }; /* 10-28: açılan sonuçla birlikte sorgu son aramalara yazılır */
  const ac = (x: DuzSatir | undefined) => { if (!x) return; kaydet(); koyA(false); x.r.onClick?.({ preventDefault() {} } as React.MouseEvent); };
  const SA = (sonAramalar && sonAramalar.liste) || [], GRC = (bos && bos.gruplar) || [];
  const cip: React.CSSProperties = { position: 'relative', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart)', border: 0, background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)' }, ust: React.CSSProperties = { padding: '0 var(--bosluk-6) var(--bosluk-4)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }, pay = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>;
  const bosAcilir = bosQ && (sonBakilan.length || SA.length || GRC.length); /* boş kutuda: son aramalar · son baktıklarınız · ürün grupları (Amazon ilkesi: arama merkez) */
  const tus = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Escape') { koyA(false); return; } if (e.key === 'Enter' && secI < 0 && (dogrudan || tumSonuc) && !(!dogrudan && duz.some((x) => x.r && x.r.vurgu)) /* 11-21: vurgu satırın içinde (x.r.vurgu); eskiden x.vurgu hep boştu */) { /* 11-20 OPS ek4 7: vurgulu satır varsa Enter ona gider (vurgu = eylem) */ e.preventDefault(); const h = dogrudan || tumSonuc; if (h && h.onClick) h.onClick(e as React.SyntheticEvent as React.MouseEvent); else if (h && h.href) window.location.assign(h.href); return; } /* 11-20 OPS görsel 13: seçim yokken Enter doğrudan eşleşmeye, yoksa bütün sonuçlar sayfasına (ilk gruba değil; eşleşme yokken de çalışır) */ if (e.key === 'Tab' && A && !mobil) { koyA(false); return; } /* 11-21 OPS ek5 10: liste boşken de (yalnız Son aramalar) ilk Tab paneli kapatır */ if (!duz.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = secI < 0 ? (e.key === 'ArrowDown' ? 0 : duz.length - 1) : (secI + (e.key === 'ArrowDown' ? 1 : -1) + duz.length) % duz.length; const hedef = duz[n]; if (hedef) setSec(hedef.k); koyA(true); } else if (e.key === 'Enter') { e.preventDefault(); ac(secI >= 0 ? duz[secI] : (duz.find((x) => x.r && x.r.vurgu) || duz[0])); } else if (e.key === 'Tab' && A) { koyA(false); } /* 11-20 OPS ek4 4: Tab paneli kapatıp sıradaki öğeye geçer; sonuçlar okla gezilir (combobox kalıbı) */ };
  const yokVar = !veriYok && yeter && !dolu.length && !dogrudan;
  const kutu = (oto: boolean) => (
    <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', height: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--surface-subtle))', border: 'var(--cizgi-ince) solid ' + (A ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))') }}>
      <Bul />
      <input data-cercevesiz="" type="search" autoFocus={oto} value={yazi ?? q} onChange={(e) => { koyQ(e.target.value); koyA(true); }} onFocus={() => koyA(true)} onKeyDown={tus} aria-activedescendant={secI >= 0 ? 'vh-ara-' + secI : undefined} placeholder={ph} aria-label={M('t.ara-2')} style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', font: 'inherit', fontSize: mobil ? 'var(--size-body)' : 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }} />
      {!(yazi ?? q) && eylemler.length ? eylemler.map((x, i) => <Button tur="ikon" key={i} type="button" aria-label={x.ad} title={x.ad} onClick={x.onClick} style={{ position: 'relative', flex: 'none', width: 'var(--kontrol-36)', height: 'var(--kontrol-36)', margin: i === eylemler.length - 1 ? '0 -8px 0 0' : 0, border: 0, borderRadius: 'var(--radius-kart)', background: 'transparent', color: 'hsl(var(--primary-navy))', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><span aria-hidden="true" data-basma-katman="" style={{ position: 'absolute', inset: 'min(0px, calc((var(--kontrol-36) - var(--hedef-min)) / 2))' }}></span>{x.simge}</Button>) : null /* f-86 S15: sitede 44 px basma alanı (görünür 36; panelde --hedef-min 36 → katman 0) */ /* kutu boşken sağda ek yollar (sesle, tara); yazınca × gelir */}
      {(yazi ?? q) ? <button data-vh-kapat="" type="button" onClick={() => koyQ('', true)} aria-label={M('t.temizle')} style={{ flex: 'none', width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', margin: '0 calc(-1 * var(--bosluk-8)) 0 0', padding: 'var(--bosluk-6)', boxSizing: 'content-box', border: 0, borderRadius: 'var(--radius-kart)', background: 'transparent', fontSize: 'var(--size-h3)', lineHeight: 1, color: 'hsl(var(--text-body))', cursor: 'pointer' }}>×</button> : null}
    </label>
  );
  /* ARIA: listbox yalnız seçenek (ve seçenek grubu) taşır. Çipler, uyarı ve boş hâl düğmeleri dışında kalır; seçenek yoksa listbox çizilmez. Mobil pencere de aynı sarmalayıcıyı kullanır. */
  const liste = (cocuk: React.ReactNode) => duz.length ? <div role="listbox" aria-label={M('t.ara-2')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>{cocuk}</div> : null;
  const sonuclar = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {kapsam && yeter ? <div role="radiogroup" aria-label={M('ds.arama-yeri')} style={{ display: 'flex', gap: 'var(--bosluk-6)', flexWrap: 'wrap' }}>{kapsam.secenekler.map((k) => { const on = kapsam.secili === k.deger; return <button key={k.deger} type="button" role="radio" aria-checked={on} onClick={() => kapsam.onSec && kapsam.onSec(k.deger)} style={{ position: 'relative', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{k.ad}</button>; })}</div> : null}
      {!yeter && mobil ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('ds.arama-en-az-2')}</span> : null}
      {bosQ && SA.length ? <div role="group" aria-label={M('ds.arama-son')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}><span lang={dil === 'EN' ? 'en' : 'tr'} style={{ ...ust, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>{M('ds.arama-son')}{sonAramalar && sonAramalar.onTemizle ? <button data-ds-ozel="ozel" type="button" tabIndex={-1} /* 11-21 OPS ek5 10: Son aramalar ve Temizle ürün grubu çipleri gibi Tab dışı (combobox: Tab paneli kapatır) */ onClick={sonAramalar.onTemizle} style={{ position: 'relative', border: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: 0, textTransform: 'none', color: 'hsl(var(--text-body))', cursor: 'pointer' }}>{pay}{M('t.temizle')}</button> : null}</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-6)' }}>{SA.slice(0, 6).map((x, i) => <button data-ds-ozel="ozel" key={i} type="button" tabIndex={-1} onClick={() => { koyQ(x, true); koyA(true); }} style={cip}>{pay}<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="12" cy="12" r="8"></circle><path d="M12 8v4l3 2"></path></svg>{x}</button>)}</div></div> : null}
      {bosQ && sonBakilan.length ? liste(<div role="group" aria-label={M('t.son-baktiklariniz')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span lang={dil === 'EN' ? 'en' : 'tr'} style={{ padding: '0 var(--bosluk-6) var(--bosluk-4)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{M('t.son-baktiklariniz')}</span>{sonBakilan.slice(0, 3).map((r, i) => { const di = duz.findIndex((x) => x.k === 'son:' + r.ad); return <SonucSatiri key={i} id={'vh-ara-' + di} r={r} secili={di === secI} onSec={() => { kaydet(); koyA(false); }} />; })}</div>) : null}
      {bosQ && GRC.length ? <div role="group" aria-label={M('t.urun-gruplari-2')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}><span lang={dil === 'EN' ? 'en' : 'tr'} style={ust}>{M('t.urun-gruplari-2')}</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-6)' }}>{GRC.map((g, i) => <button data-ds-ozel="ozel" key={i} type="button" tabIndex={-1} onClick={(e) => { koyA(false); g.onClick?.(e); }} style={cip}>{pay}{g.ad}</button>)}</div></div> : null}
      {yeter && uyari && !yokVar ? <span role="status" style={{ padding: 'var(--bosluk-2) var(--bosluk-6) var(--bosluk-4)', fontSize: 'var(--size-overline)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{uyari}</span> : null}
      {yokVar && bunuMu ? <button data-ds-ozel="ozel" type="button" onClick={(e) => bunuMu.onClick?.(e)} style={{ alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-6)', border: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer', textAlign: 'left' }}>{bunuMu.metin}</button> : null}
      {yokVar ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-6)' }}>
          <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{M('ds.arama-yok-baslik', { q: q.trim() })}</span>
          <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{M('ds.arama-yok-yazim')}</span>
          {bos && bos.gruplar && bos.gruplar.length ? <><span lang={dil === 'EN' ? 'en' : 'tr'} style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{M('ds.arama-yok-gruplar')}</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>{bos.gruplar.map((g, i) => <button data-ds-ozel="ozel" key={i} type="button" tabIndex={-1} onClick={(e) => { koyA(false); g.onClick?.(e); }} style={{ position: 'relative', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart)', border: 0, background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{g.ad}</button>)}</div></> : null}
          {bos && bos.onTeklif ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)', paddingTop: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{M('ds.arama-yok-teklif')}</span><button data-ds-ozel="ozel" type="button" onClick={(e) => { koyA(false); bos.onTeklif?.(e); }} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, cursor: 'pointer' }}>{M('t.teklif-iste')}</button></div> : null}
        </div>
      ) : null}
      {yeter ? liste(<>
      {dogrudan ? (
        <div role="group" aria-label={M('ds.arama-dogrudan-git')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
          <span lang={dil === 'EN' ? 'en' : 'tr'} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-6) var(--bosluk-4)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}><LevelIcon seviye="urun-turu" boyut={16} />{M('ds.arama-dogrudan-git')}</span>
          <SonucSatiri id={'vh-ara-0'} r={{ ...dogrudan, sag: dogrudan.sag || '→' }} vurgu={false} secili={secI === 0} onSec={() => { kaydet(); koyA(false); }} />
          {(dogrudan.seriler || []).map((r, i) => <SonucSatiri key={i} id={'vh-ara-' + (i + 1)} r={r} secili={secI === i + 1} onSec={() => { kaydet(); koyA(false); }} />)}
        </div>
      ) : null}
      {yeter ? dolu.map((g, gi) => { const lim = g.sinir ?? (g.seviye === 'model' ? 6 : 4), L = g.sonuclar.slice(0, lim); return (
        <div key={gi} role="group" aria-label={g.ad} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
          <span lang={dil === 'EN' ? 'en' : 'tr'} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-6) var(--bosluk-4)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}><LevelIcon seviye={g.seviye} boyut={16} />{g.ad + (g.sonuclar.length > lim ? ' · ' + g.sonuclar.length : '')}</span>
          {L.map((r, i) => { const di = duz.findIndex((x) => x.k === g.seviye + ':' + r.ad); return <SonucSatiri key={i} id={'vh-ara-' + di} r={r} vurgu={false} secili={di === secI} onSec={() => { kaydet(); koyA(false); }} />; })}
        </div>); }) : null}
      {tumVar && tumSonuc ? (() => { const di = duz.findIndex((x) => x.k === 'tum:'); return <a id={'vh-ara-' + di} role="option" aria-selected={di === secI} href={tumSonuc.href || '#'} onClick={(e) => { koyA(false); tumSonuc.onClick?.(e); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', marginTop: 'var(--bosluk-2)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: di === secI ? 'var(--radius-kucuk)' : 0, background: di === secI ? 'hsl(var(--surface-subtle))' : 'transparent', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tumSonuc.metin}</span><span aria-hidden="true">→</span></a>; })() : null}
      </>) : null}
    </div>
  );
  const tasi = (pencere: React.ReactElement) => (tasimaYeri ? createPortal(pencere, tasimaYeri) : pencere);
  if (mobil) {
    return (
      <>
        <Button tur="ikon" type="button" onClick={() => koyA(true)} aria-label={genisKutu ? undefined : M('t.ara-2')} style={genisKutu ? { position: 'relative', flex: '1 1 auto', minWidth: 0, height: 'var(--kontrol-40, 40px)', padding: '0 var(--bosluk-14)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-inset))', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', ...style } : { flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, borderRadius: 'var(--radius-kart-buyuk)', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', ...style }}>{genisKutu ? <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span> : null /* 11-06: kutu 40 görünür, basma 44 */}<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true" style={{ stroke: 'hsl(var(--primary-navy))', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg>{genisKutu ? <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{yerTutucu || M('tx.aramaIpucu')}</span> : null}</Button>
        <span ref={isaret} hidden />
        {A ? tasi(
          <div role="dialog" aria-label={M('t.ara-2')} style={{ position: 'fixed', inset: 0, zIndex: 70, display: 'flex', flexDirection: 'column', whiteSpace: 'normal', background: 'hsl(var(--surface-card))', fontFamily: 'var(--font-sans)', animation: 'vhAraSol var(--hareket-normal, 200ms) var(--hareket-egri, ease-out)' }}><style>{'@keyframes vhAraSol{from{opacity:0}to{opacity:1}}@keyframes vhAraYana{from{clip-path:inset(0 0 0 calc(100% - 52px) round 24px)}to{clip-path:inset(0 0 0 0 round 0)}}@media (prefers-reduced-motion:reduce){[data-vh-ara-ust]{animation:none !important}}'}</style>
            <div data-vh-ara-ust="" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-10) var(--bosluk-12)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', animation: 'vhAraYana 240ms var(--hareket-egri, ease-out)' /* ⌕'den sola doğru açılır (Recep 10-27) */ }}>
              <Button tur="ikon" type="button" onClick={() => koyA(false)} aria-label={M('t.geri-2')} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, background: 'transparent', fontSize: 'var(--size-simge-yazi-buyuk)', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>‹</Button>
              {kutu(true)}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--bosluk-12)' }}>{sonuclar}</div>
          </div>
        ) : null}
      </>
    );
  }
  return (
    <div ref={kok} style={{ position: 'relative', flex: '1 1 auto' /* 10-27: sabit taban sütun içinde yükseklik oluyordu (Bilgi Merkezi 196 px boşluk); header genişliği SiteShell style ile verir */, minWidth: 0, display: 'flex', fontFamily: 'var(--font-sans)', ...style }}>
      {kutu(false)}
      {A && (yeter || bosAcilir) ? <div data-acik-yuzey="" style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + var(--bosluk-8))', zIndex: 40, maxHeight: 'var(--panel-en)', overflowY: 'auto', padding: 'var(--bosluk-12)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: '0 var(--bosluk-12) var(--bosluk-32) hsl(var(--primary-navy) / 0.18)' }}>{sonuclar}</div> : null}
    </div>
  );
}
function SonucSatiri({ r, onSec, vurgu = false, secili = false, id }: { r: SearchBoxSonuc; onSec: () => void; vurgu?: boolean; secili?: boolean; id: string }) {
  const [hv, setHv] = React.useState(false);
  return (
    <a id={id} role="option" aria-selected={secili} href={r.href} onClick={(e) => { onSec(); r.onClick?.(e); }} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ cursor: 'pointer' /* href'siz satırda da el işaretçisi (Recep 10-27) */, display: 'grid', gridTemplateColumns: (r.foto ? '44px' : '2px') + ' minmax(0,1fr) auto', gap: 'var(--bosluk-10)', alignItems: 'center', minHeight: 'var(--kontrol-52)', padding: 'var(--bosluk-4) var(--bosluk-6)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', background: hv || vurgu || secili ? 'hsl(var(--surface-subtle))' : 'transparent', border: 'var(--cizgi-ince) solid ' + (vurgu || secili ? 'hsl(var(--primary-navy))' : 'transparent'), textDecoration: 'none', color: 'hsl(var(--text-strong))' }}>
      {r.foto ? <span style={{ width: 'var(--hedef-min)', height: 'var(--bosluk-40)', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><MedyaImg src={r.foto} alt={r.ad} width={44} height={40} loading="lazy" decoding="async" style={{ width: 'auto', height: 'auto', maxWidth: '84%', maxHeight: '84%', mixBlendMode: 'multiply' }} /></span> : <span aria-hidden="true" style={{ alignSelf: 'stretch', width: 'var(--bosluk-2)', margin: 'var(--bosluk-4) 0', justifySelf: 'start', borderRadius: 'var(--cizgi-ince)', background: 'hsl(var(--primary-navy))' }}></span> /* #17 D: fotoğrafsız → boş kutu yok, 2 px petrol sol kural */}
      <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cizgi-ince)', minWidth: 0 }}><b style={{ fontSize: 'var(--size-caption)', lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.ad}</b>{r.alt ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.alt}</span> : null}</span>
      {r.sag ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.sag}</span> : <span></span>}
    </a>
  );
}
