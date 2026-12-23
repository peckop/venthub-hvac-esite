'use client'

import React from 'react';
import { kaydirmaKilit } from '../shell/KiyasBaglam';
import { Button } from '../button/Button';

/* Panel — yandan (masaüstü) / alttan (mobil) açılan pencere. Tek kaynak: model paneli, teklif paneli, mobil kategori paneli bunu kullanır (Recep 10-26).
 * Masaüstü: sağda, tam yükseklik, genişlik `genislik` (varsayılan 560, en çok %92), sol köşeler --radius-kart. Mobil: altta, en çok %85 yükseklik, üst köşeler --radius-kart-buyuk, tutamak.
 * Üst satır: başlık (Schibsted 20/700) + alt satır + 44 px kapat. Gövde kayar; `altBolum` verilirse altta sabit durur.
 * eylemler (Recep 10-27 "bütün panellerde aynı standart"): alttaki düğmelerin tek kalıbı — { ana?, ikincil? } ({ ad, onClick, href?, disabled? }). Mobil: tek satır, solda ikincil (sade, içerik kadar), sağda ana (dolu kiremit, kalan genişlik); ana yoksa ikincil tam genişlik. Masaüstü: alt alta tam genişlik, ana üstte, ikincil çerçeveli. altBolum'daki ek içerik (toplam, form alanı) düğmelerin üstünde kalır.
 * koyu: petrol zemin (katalog kipi gibi koyu arayüzler).
 * baslikKoyu (Recep 10-27 "bembeyaz, ruhsuz"): yalnız üst bant petrol (tutamak + başlık + alt satır + ✕), gövde beyaz; isaret verilirse başlığın solunda 32 px marka işareti. Giriş/kayıt gibi kimlik panelleri.
 * Kapanma (kullanıcı deneyimi kuralı 10-26): perdeye tıklayınca, Esc'e basınca, mobilde parmakla aşağı çekince (11-22); seçim sonrası kapatmak çağıranın. Açılınca odak pencereye (Tab ile ✕), kapanınca açan öğeye döner. Açıkken sayfa kaymaz. */
export interface PanelEylem {
  ad: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  /** yalnız ana: 'cerceveli' → işi bitirmeyen ana eylem (filtrede "N modeli göster"). */
  tur?: 'ana' | 'cerceveli' | 'tehlike';
}

export interface PanelProps {
  /** Petrol zemin (koyu arayüz). */
  koyu?: boolean;
  /** Yalnız üst bant petrol, gövde beyaz (giriş/kayıt gibi kimlik panelleri). */
  baslikKoyu?: boolean;
  /** baslikKoyu ile: başlığın solunda marka işareti (kiracı logosu, açık zemin için). */
  isaret?: string;
  acik?: boolean;
  onKapat?: () => void;
  baslik?: React.ReactNode;
  alt?: React.ReactNode;
  mobil?: boolean;
  /** Masaüstünde hangi kenardan açılır. Varsayılan 'sag'; 'sol' katalog ağacı için. */
  taraf?: 'sag' | 'sol';
  /** Masaüstü genişliği px (varsayılan 560). */
  genislik?: number;
  /** Altta sabit bölüm (toplam, not alanı gibi ek içerik); düğmeler için eylemler. */
  altBolum?: React.ReactNode;
  /** Alttaki düğmeler, tek kalıp: mobilde tek satır (ikincil sade + ana dolu), masaüstünde alt alta. */
  eylemler?: { ana?: PanelEylem; ikincil?: PanelEylem };
  /** Kapanma sorusu (11-14): eylemler.ana varsa ve bir alana yazıldıysa perde / Esc / ✕ önce "Kaydetmeden kapat · Vazgeç" sorar. Ayrı prop yok. */
  /** Hata yazısı: alttaki düğmelerin hemen üstünde, kaydırmadan görünür (11-13). Form içine ayrıca hata satırı yazılmaz. */
  hata?: string;
  /** Açılınca odaklanacak ilk alanın id'si (form çekmecesi · 11-26 F4). Verilmezse odak pencerenin kendisinde. */
  odak?: string;
  /** URN-327 KP-16: açılınca odak pencerenin kendisine değil, panelin ilk odaklanabilir öğesine geçer (erişilebilirlik: kıyas paneli). `odak` verilmişse o kazanır. Varsayılan kapalı: öteki paneller aynen kalır. */
  ilkOgeyeOdak?: boolean;
  /** 11-27: süzgeç gibi anında uygulanan çekmece — kapatırken "kaydedilmedi" sorusu hiç çıkmaz. */
  sorma?: boolean;
  children?: React.ReactNode;
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

type Surukle = { y0: number; t0: number; dy: number; ic: boolean; yon: number }
type YaziAlani = HTMLInputElement | HTMLTextAreaElement

/** Alttaki eylem düğmesi (arşivde Panel içindeki `d` yardımcısı; çizim aynı, kapanış işleyicisi `tik` ile gelir). */
function EylemDugme({ x, tur, st, tik }: { x: PanelEylem; tur: NonNullable<PanelEylem['tur']> | 'sade'; st?: React.CSSProperties; tik?: () => void }) {
  return <Button tur={tur as 'ana' | 'cerceveli' | 'sade'} tam={!st} href={x.href} disabled={x.disabled} onClick={tik ?? x.onClick} style={st}>{x.ad}</Button>;
}

export function Panel({ sorma = false, odak, ilkOgeyeOdak = false, koyu = false, baslikKoyu = false, isaret, acik = false, onKapat, baslik, alt, mobil = false, genislik = 560, taraf = 'sag', altBolum, eylemler, hata, children, metin, style }: PanelProps) {
  const M = (k: string) => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */ : s; };
  const kR = React.useRef<HTMLButtonElement>(null), aR = React.useRef<HTMLDivElement>(null), pR = React.useRef<HTMLDivElement>(null), gR = React.useRef<HTMLDivElement>(null), sR = React.useRef<Surukle | null>(null), onceki = React.useRef<Element | null>(null), kirli = React.useRef<boolean | string>(false), [sor, setSor] = React.useState(false);
  /* 11-14 (Chrome A5 sınıfı · kalıp): çekmecede bir alana yazıldıysa perde, Esc ve ✕ önce sorar; kaydet/vazgeç çağıranın düğmeleri sormaz. Sayfa bir şey yazmaz: yazma olayı çekmecenin kendisinden dinlenir. */
  const ilkD = React.useRef(new WeakMap<Element, string>()); /* 11-23 OPS tur2 2: olay yoluna güvenmeden — odaklanılan alanın ilk değeri saklanır, kapanırken değişmiş ve dolu bir yazı alanı var mı bakılır */
  const yaziVar = () => { const a = aR.current; if (!a) return false; if (Array.from(a.querySelectorAll('iframe')).some((f) => { try { const w = f.contentWindow as (Window & { __vhDegisti?: boolean }) | null; return !!(w && w.__vhDegisti); } catch { return false; } })) return true; /* 11-29 Recep karar: iş penceresindeki sayfada (yeni ürün) kaydedilmemiş değişiklik varsa ✕, perde, Esc sorar */ return Array.from(a.querySelectorAll<YaziAlani>('textarea, input')).some((el) => (el.tagName === 'TEXTAREA' || (/^(text|email|tel|number|url|decimal|)$/.test(el.type || '') && el.type !== 'search')) && String(el.value || '').trim() && ilkD.current.has(el) && el.value !== ilkD.current.get(el)); } /* 11-28 zip 25 (2): yalnız kullanıcının dokunduğu alan sayılır (odakta ilk değer alınır); önceden dolu gelen alan kirli sayılmaz */ /* 11-27 TASARIM zip22 4: o anki alanlara bakılır (bir kez yazılıp silinen alan 'yazı var' sayılmaz; Temizle'den sonra boş form sormaz) */;
  const kapat = () => { if (!sorma && yaziVar()) setSor(true); else onKapat?.(); } /* sorma: anında uygulanan süzgeç çekmecesi hiç sormaz */ /* 11-23 OPS dış göz 1: kaydet düğmesi olmayan formda da (Beni arayın: kendi Gönder'i) yazı yazıldıysa sorar; süzgeç/ayar (kutu, seçim) sormaz */ /* yalnız kaydet düğmesi olan çekmece (form) sorar; anında kaydeden ayar ve süzgeç çekmeceleri sormaz */;
  const escOlay = React.useEffectEvent((e: KeyboardEvent) => { if (e.key === 'Escape') { kapat(); return; } if (e.key === 'Tab' && aR.current && [...document.querySelectorAll('div[role=dialog]')].pop() === aR.current /* üst üste pencerede yalnız en üstteki */) { const F = [...aR.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null); if (!F.length) return; const ilk = F[0], son = F[F.length - 1], ak = document.activeElement; if (!ilk || !son) return; if (e.shiftKey && (ak === ilk || ak === aR.current || !aR.current.contains(ak))) { e.preventDefault(); son.focus(); } else if (!e.shiftKey && (ak === son || !aR.current.contains(ak))) { e.preventDefault(); ilk.focus(); } } }) /* 11-26 TASARIM K6: odak pencerede döner (Tab / Shift+Tab) */;
  const odakVer = React.useEffectEvent(() => { const ilk = odak ? document.getElementById(odak) : null; if (ilk) { ilk.focus({ preventScroll: true }); return; } if (ilkOgeyeOdak && aR.current) { const ilkOge = [...aR.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].find((x) => x.offsetParent !== null); if (ilkOge) { ilkOge.focus({ preventScroll: true }); return; } } if (aR.current) aR.current.focus({ preventScroll: true }); }); /* 11-26 TASARIM F4: odak verilirse ilk alan (form çekmecesi); yoksa pencere */ /* Recep 10-28: odak pencerenin kendisine (✕ etrafında halka çıkmıyordu değil, çıkıyordu); Tab ilk öğe olarak ✕'e gelir */
  React.useEffect(() => {
    if (!acik) return;
    onceki.current = document.activeElement; kirli.current = false;
    const esc = (e: KeyboardEvent) => escOlay(e);
    document.addEventListener('keydown', esc);
    const birak = kaydirmaKilit(); /* tek sayaçlı kilit (KiyasBaglam) */
    setTimeout(() => odakVer(), 0);
    return () => { document.removeEventListener('keydown', esc); birak(); const o = onceki.current as HTMLElement | null; if (o && o.focus) o.focus(); setSor(false); /* sor sıfırlaması açılışta değil kapanışta (aynı sonuç: kapalıyken çizilmez, açılışta false) */ };
  }, [acik]);
  if (!acik) return null;
  /* 11-22 (Recep: "yarım açılan ekranı elimle, Android'deki gibi tutarak kapatabilmeliyim · hassas kontrol"): mobilde pencere parmağı birebir izler. Başlıktan her zaman, gövdeden yalnız gövde en üstteyken aşağı çekilir.
   * Bırakınca: yüksekliğin 1/4'ünden fazla ya da hızlı (0,5 px/ms) çekildiyse kapanır; değilse yerine döner. Yukarı çekme dirençli (1/4). Kapanma kuralı aynı: formda yazı varsa önce sorar. */
  const bas = (e: React.TouchEvent) => { const p = e.touches[0]; if (!p) return; const ic = Boolean(gR.current && gR.current.contains(e.target as Node)); if (ic) { sR.current = null; return; } /* 11-27 TSR-56 3: sürükleme yalnız tutamaç ve başlıktan (gövdede 4 px harekette sürükleniyor, dokunulan bağlantı 8 px kayıyordu) */ /* 11-23 OPS dış göz 2: koşul tersti — içerik kaymışken gövdeden çekmek pencereyi değil içeriği kaydırır */ sR.current = { y0: p.clientY, t0: Date.now(), dy: 0, ic, yon: 0 }; };
    const git = (e: React.TouchEvent) => { const s = sR.current, a = aR.current, p = e.touches[0]; if (!s || !a || !p) return; const dy = p.clientY - s.y0; if (!s.yon) { if (Math.abs(dy) < 12) return; /* eşik 12 px */ s.yon = dy > 0 ? 1 : -1; if (s.ic && s.yon < 0) { sR.current = null; return; } } s.dy = dy; const h = a.offsetHeight || 1, y = dy > 0 ? dy : dy / 4; a.style.transition = 'none'; a.style.transform = 'translateY(' + y + 'px)'; if (pR.current) { pR.current.style.transition = 'none'; pR.current.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / h)); } };
    const bit = () => { const s = sR.current, a = aR.current; sR.current = null; if (!s || !a || !s.yon) return; const h = a.offsetHeight || 1, v = s.dy / Math.max(1, Date.now() - s.t0), gec = 'transform var(--hareket-normal, 250ms) var(--hareket-egri), opacity var(--hareket-normal, 250ms) var(--hareket-egri)'; const geri = () => { a.style.transition = gec; a.style.transform = ''; if (pR.current) { pR.current.style.transition = gec; pR.current.style.opacity = ''; } };
      if (s.dy > h / 4 || (v > 0.5 && s.dy > 40)) { if (yaziVar() || (kirli.current && eylemler && eylemler.ana)) { geri(); setSor(true); return; } a.style.transition = gec; a.style.transform = 'translateY(100%)'; if (pR.current) { pR.current.style.transition = gec; pR.current.style.opacity = '0'; } setTimeout(() => onKapat && onKapat(), 220); } else geri(); };
  const surukle = mobil ? { onTouchStart: bas, onTouchMove: git, onTouchEnd: bit, onTouchCancel: bit } : {};
  const konum: React.CSSProperties = mobil
    ? { left: 0, right: 0, bottom: 0, maxHeight: '85%', borderRadius: 'var(--radius-kart-buyuk) var(--radius-kart-buyuk) 0 0' }
    : taraf === 'sol' ? { top: 0, left: 0, bottom: 0, width: 'min(' + (genislik >= 400 && genislik <= 640 ? 'var(--cekmece-gen, 520px)' : genislik + 'px') + ', 92%)' /* 11-27 C 4.2: form çekmecesi tek genişlik (560/520/480 → token); önizleme/iş penceresi (640+) kendi genişliğinde */, borderRadius: '0 var(--radius-kart) var(--radius-kart) 0' } /* sol (Recep 10-30): katalog ağacı kenar paneli */
    : { top: 0, right: 0, bottom: 0, width: 'min(' + (genislik >= 400 && genislik <= 640 ? 'var(--cekmece-gen, 520px)' : genislik + 'px') + ', 92%)' /* 11-27 C 4.2: form çekmecesi tek genişlik (560/520/480 → token); önizleme/iş penceresi (640+) kendi genişliğinde */, borderRadius: 'var(--radius-kart) 0 0 var(--radius-kart)' };
  return (
    <>
      <div ref={pR} onClick={kapat} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'hsl(var(--text-strong) / 0.45)' }}></div>
      <div ref={aR} {...surukle} tabIndex={-1} onFocusCapture={(e) => { const t = e.target as YaziAlani; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && !ilkD.current.has(t)) ilkD.current.set(t, t.value); }} onInputCapture={(e) => { const tt = e.target as YaziAlani, yz = tt && (tt.tagName === 'TEXTAREA' || (tt.tagName === 'INPUT' && /^(text|email|tel|number|url|)$/.test(tt.type || '') && tt.type !== 'search')); kirli.current = yz && String(tt.value || '').trim() ? 'yazi' : (kirli.current || true); const a = e.target as HTMLElement; requestAnimationFrame(() => { if (!a || !a.isConnected || document.activeElement !== a) return; let s: HTMLElement | null = a.parentElement; while (s && s !== aR.current && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement; const alt = aR.current && aR.current.lastElementChild; if (!s || s === aR.current || !alt) return; const r = a.getBoundingClientRect(), at = alt.getBoundingClientRect().top; if (r.bottom > at - 8) s.scrollTop += r.bottom - at + 16; }); } /* tur 20: yazarken alttaki düğme bölümü (hata satırı, Kaydet/Vazgeç) alanın üstüne binmez */} onChangeCapture={() => { kirli.current = true; }} role="dialog" aria-modal="true" aria-label={typeof baslik === 'string' ? baslik : undefined} style={{ position: 'fixed', zIndex: 71, ...konum, display: 'flex', flexDirection: 'column', background: koyu ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-overlay)', overflow: 'hidden', outline: 'none', fontFamily: 'var(--font-sans)', color: koyu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', ...style }}>
        <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', background: baslikKoyu ? 'hsl(var(--primary-navy))' : 'transparent', color: baslikKoyu || koyu ? 'hsl(var(--text-on-dark))' : 'inherit' }}>
        {mobil ? <span aria-hidden="true" style={{ alignSelf: 'center', width: 'var(--bosluk-40)', height: 'var(--bosluk-4)', margin: 'var(--bosluk-10) 0 0', borderRadius: 'var(--bosluk-2)', background: baslikKoyu ? 'hsl(var(--text-on-dark) / 0.35)' : 'hsl(var(--border-control))' }}></span> : null}
        <div style={{ display: 'flex', alignItems: baslikKoyu ? 'center' : 'flex-start', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: baslikKoyu ? (mobil ? '12px 16px 18px' : '22px 20px 22px') : (mobil ? '10px 16px 12px' : '18px 20px 14px'), borderBottom: baslikKoyu ? 0 : 'var(--cizgi-ince) solid ' + (koyu ? 'hsl(var(--surface-dark-inset))' : 'hsl(var(--border-hairline))') }}>
          {isaret ? <img src={isaret} alt="" aria-hidden="true" style={{ flex: 'none', width: 'var(--simge-32)', height: 'var(--simge-32)', objectFit: 'contain', display: 'block' }} /> : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, flex: '1 1 auto' }}>
            {baslik ? <span style={{ fontFamily: 'var(--font-baslik)', fontSize: baslikKoyu ? (mobil ? 'var(--size-h2-mobil, 18px)' : 'var(--size-h2, 22px)') : mobil ? 'var(--size-h3)' : '20px', fontWeight: 700, lineHeight: 1.25 }}>{baslik}</span> : null}
            {alt ? <span style={{ fontSize: 'var(--size-caption)', color: baslikKoyu || koyu ? 'hsl(var(--text-on-dark-muted))' : 'hsl(var(--text-body))' }}>{alt}</span> : null}
          </div>
          <Button tur="kapat" dugmeRef={kR} koyuZemin={!!(koyu || baslikKoyu)} onClick={kapat} aria-label={M('t.kapat')} style={{ margin: baslikKoyu ? '0 calc(-1 * var(--bosluk-8)) 0 0' : 'calc(-1 * var(--bosluk-6)) calc(-1 * var(--bosluk-8)) 0 0' }}>✕</Button>{/* 11-24 Recep: panel ✕ ortak kapat düğmesinden (üstüne gelince kiremit; önce elle çizilmişti) */}
        </div>
        </div>
        <div ref={gR} data-panel-govde="" style={{ '--alan-yon': 'column', '--alan-hiza': 'stretch', '--alan-etiket-esnek': '0 0 auto', '--alan-kontrol-esnek': '1 1 auto', '--alan-sar-ac': 'nowrap', '--ayar-kontrol': '100%' /* 11-30 OPS: bütün çekmecelerde alan etiketi üstte, kutu çekmece genişliğinde (tek yer; yeni görünümün yan etiketi dar çekmeceyi bölüyordu) */, overscrollBehavior: mobil ? 'contain' : undefined, '--kaydirma-ust': mobil ? '12px' : '16px' /* 11-21 OPS ek5 7: yapışık başlık (CompareTable) kabın üst dolgusunu örtsün */, flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: mobil ? '12px 16px' : '16px 20px' } as React.CSSProperties}>{children}</div>
        {altBolum || eylemler || hata || sor ? <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: mobil ? '12px 16px calc(16px + env(safe-area-inset-bottom, 0px))' : '14px 20px 18px', borderTop: 'var(--cizgi-ince) solid ' + (koyu ? 'hsl(var(--surface-dark-inset))' : 'hsl(var(--border-hairline))') }}>{sor ? <div role="alertdialog" data-panel-kirli="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--action-terracotta-deep))', borderRadius: 'var(--radius-kucuk)' }}><p style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.45, color: koyu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))' }}>{M('pnl.kirli')}</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}><Button tur="cerceveli" onClick={() => { setSor(false); kirli.current = false; onKapat?.(); }}>{M('pnl.kirli-kapat')}</Button><Button tur="sade" onClick={() => setSor(false)}>{M('pnl.kirli-kal')}</Button></div></div> : null}{altBolum}{hata ? <p role="alert" data-panel-hata="" style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.45, fontWeight: 600, color: koyu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--status-danger))', textWrap: 'pretty' }}>{hata}</p> : null /* 11-13 Chrome raporu 1-5: hata düğmenin hemen üstünde, kaydırmadan görünür */}{eylemler && (eylemler.ana || eylemler.ikincil) ? (() => { const a = eylemler.ana, b0 = eylemler.ikincil, vzg = b0 && (b0.onClick === onKapat || /^(vazgeç|cancel|iptal)$/i.test(String(b0.ad || '').trim())) /* 11-28 zip 25 (1): sayfanın verdiği "Vazgeç" de kapatmadır; ikinci Vazgeç çizilmez */, b = b0, tik = b0 && vzg ? kapat : undefined /* 11-26 TASARIM G6: ikincil düğme kapatmaksa (Vazgeç) ✕ ve Esc gibi önce sorar */; if (mobil && b && !vzg) return <div data-panel-eylem="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>{a ? <EylemDugme x={a} tur={a.tur === 'cerceveli' || a.tur === 'tehlike' ? a.tur : 'ana'} /> : null}<EylemDugme x={b} tur="cerceveli" /><Button tur="sade" tam onClick={kapat}>{M('t.vazgec')}</Button></div> /* 11-28 R1 (zip 34): telefonda üç düğme tek satıra sığmıyor, yazı kırpılıyordu → alt alta, tam genişlik; tek dolu birincil üstte */; return <div data-panel-eylem="" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>{b && vzg ? <EylemDugme x={b} tur="cerceveli" st={{ flex: 'none' }} tik={tik} /> : <Button tur="cerceveli" onClick={kapat}>{M('t.vazgec')}</Button>}<span style={{ flex: 1 }}></span>{b && !vzg ? <EylemDugme x={b} tur="cerceveli" st={{ flex: 'none' }} /> : null}{a ? <EylemDugme x={a} tur={a.tur === 'cerceveli' || a.tur === 'tehlike' ? a.tur : 'ana'} st={mobil ? { flex: 1 } : { flex: 'none', minWidth: 'var(--dugme-ana-min, 120px)' }} /> : null}</div> /* 11-27 C 4.2: çekmece tek biçim — solda tek Vazgeç (çerçeveli), sağda ikincil (çerçeveli) ve tek dolu birincil; başka renk (lacivert) birincil yok */ /* 11-27 TSR-54 D1/D2: çekmece eylemi sayfa eylem çubuğuyla aynı: sağda, Vazgeç solda (metin düğmesi), birincil en sağda; tam genişlik değil. İkincil verilmeyen çekmecede Vazgeç kendiliğinden (✕ gibi sorar). */; })() : null}</div> : null}
      </div>
    </>
  );
}
