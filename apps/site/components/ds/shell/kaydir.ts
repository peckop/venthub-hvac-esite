'use client'

/* Bölüme kaydır (11-28 TSR-84 · TSR-86 · TSR-324): sitede ve panelde tek kaydırma yardımcısı.
 * TSR-324 (hareket aşağı yukarı oynuyordu; OPS ölçümü 1604: scrollY 0→782→588→763, altı kaydırma çağrısı): yumuşak kaydırma sürerken
 * 520/900 ms zamanlayıcıları anlık düzeltme yapıyor, düzeltme yukarı gidince gizlenen başlığı geri çağırıp yeni düzeltme doğuruyordu.
 * Artık: (1) varış yeri baştan doğru hesaplanır (aşağı inerken başlık gizlenir → yalnız şerit payı; yukarı çıkarken başlık görünür → tam pay),
 * (2) hareket tek `scrollBy` çağrısıdır, sürerken HİÇBİR düzeltme yapılmaz, (3) bitiş `scrollend` ile ya da (vermeyen tarayıcıda) konumun durulmasıyla
 * anlaşılır, (4) tek düzeltme yalnız bitişten sonra, başlık geçişi oturunca ve yalnız hâlâ sapma varsa yapılır, (5) kullanıcı tekerlek/dokunma/tuşla
 * kaydırırsa ya da yeni bir kaydırma başlarsa bekleyen düzeltme iptal edilir. */

export interface BolumeKaydirEk { pay?: number; ani?: boolean; odak?: boolean | HTMLElement }

/** Başlık gizlenme kuralı (components/kabuk/baslik-gizleme.ts): ilk 80 px ve sayfa dibi (8 px) görünür; aşağı kayınca gizli. */
const ILK_GORUNUR = 80;
const DIP = 8;
/** Kaydırma durmuş sayılır: konum bu kadar ms değişmedi (scrollend yoksa yedek). */
const DURULMA_MS = 180;
const YOKLAMA_MS = 60;
/** Yedek yoklama üst sınırı: yumuşak kaydırma bundan uzun sürmez. */
const EN_COK_MS = 2500;
/** Bitişten sonra başlık geçişi (`top` geçişi) oturana dek beklenir; sonra tek ölçüm. */
const OTURMA_MS = 300;
const SAPMA = 4;
const SON_BOSLUK = 16;
/** Başlığın tam boyu (olcu-koku.tsx `--kabuk-tam`); pay token'ının başlık kısmı. */
const BASLIK_BOYU = 'var(--kabuk-tam, var(--kabuk-ust, 0px))';

/**
 * Site başlığı DIŞINDA üstte yapışık duran bantların (bölüm şeridi, mekân sekme şeridi vb.) varıştaki toplam boyu. İşarete güvenilmez, ÖLÇÜLÜR:
 * `position: sticky|fixed`, üst konumu (`top`) px olan, görünür, geniş (pencerenin %60'ı) ve kısa (pencerenin üçte biri altı) her öğe aday;
 * hedefin kendisi/atası/torunu ve site başlığı (`[data-kabuk-baslik]`) sayılmaz. Bantların `top` değeri başlık görünürken başlığın altından
 * başlar; varışta başlık gizliyse o pay düşer: `goreli = top - kabukUst`. Üst üste binen bantlar için en alttaki kenar (`goreli + boy`) alınır.
 * `kabukUst`: başlığın şu an görünen boyu (`--kabuk-ust`, gizliyken 0).
 */
const yapisikYigin = (el: Element, kabukUst: number): number => {
  const W = window.innerWidth, H = window.innerHeight, bantlar: Array<{ ust: number; boy: number }> = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (e === el || e.contains(el) || el.contains(e) || e.closest('[data-kabuk-baslik]') || e.querySelector('[data-kabuk-baslik]')) continue;
    const cs = getComputedStyle(e);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const ust = parseFloat(cs.top);
    if (!Number.isFinite(ust) || ust > H / 3) continue;
    const r = e.getBoundingClientRect();
    if (r.width < W * 0.6 || r.height <= 0 || r.height >= H / 3) continue;
    bantlar.push({ ust, boy: r.height });
  }
  bantlar.sort((a, b) => a.ust - b.ust);
  let yigin = 0;
  for (const b of bantlar) yigin = Math.max(yigin, Math.max(0, b.ust - kabukUst) + b.boy);
  return yigin;
};

export const kayanKap = (el: Element | null): HTMLElement | null => { let k: HTMLElement | null = el && el.parentElement; while (k && k !== document.body && k !== document.documentElement && !(/(auto|scroll)/.test(getComputedStyle(k).overflowY) && k.scrollHeight > k.clientHeight)) k = k.parentElement; return k && k !== document.body && k !== document.documentElement ? k : null; };

/** `--capa-pay` (başlığın tam boyu + şerit + 16) ya da verilen CSS uzunluğu, öğenin bağlamında ölçülür. */
export const capaPay = (el: Element, ifade = 'var(--capa-pay)'): number => { const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:' + ifade; (el.parentElement || document.body).appendChild(p); const h = p.offsetHeight; p.remove(); return h; };

const konumOku = (k: HTMLElement | null): number => (k || document.scrollingElement || document.documentElement).scrollTop;

/** Üst kenara yapışık (fixed/sticky) öğelerin alt kenarı: bölüm başlığı bunun altında durmalı. */
const ustuKapatan = (k: HTMLElement | null, el: Element): number => {
  const W = window.innerWidth, H = window.innerHeight; let alt = k ? k.getBoundingClientRect().top : 0;
  for (const x of [W * 0.25, W * 0.5, W * 0.75]) {
    let y = alt + 1;
    for (let n = 0; n < 6 && y < H / 2; n++) {
      const L = document.elementsFromPoint(x, y); let b: number | null = null;
      for (const e of L) {
        if (e === el || el.contains(e)) break;
        let p: Element | null = e;
        while (p && p !== document.body) {
          const cs = getComputedStyle(p);
          if ((cs.position === 'fixed' || cs.position === 'sticky') && cs.visibility !== 'hidden') { const r = p.getBoundingClientRect(); if (r.top <= y && r.bottom > y && r.height < H / 2) { b = Math.max(b || 0, r.bottom); } break; }
          p = p.parentElement;
        }
      }
      if (b == null) break; y = b + 1;
    }
    alt = Math.max(alt, y - 1);
  }
  return alt;
};

/** Varış için kaydırma miktarı (dy). Pencere kaydırmasında başlığın VARIŞTA görünür mü gizli mi olacağı baştan bilinir (baslik-gizleme.ts kuralı). */
const varisHesabi = (el: Element, k: HTMLElement | null, ek: BolumeKaydirEk): number => {
  const ust = k ? k.getBoundingClientRect().top : 0, konum = el.getBoundingClientRect().top - ust;
  if (ek.pay != null) return konum - ek.pay;
  if (k) return konum - capaPay(el);
  /* Pay varsayılmaz (TSR-324): yapışık bantlar tıklama anında ölçülür (işaretsiz de); başlık boyu ölçülür. */
  const seritBoy = yapisikYigin(el, capaPay(el, 'var(--kabuk-ust, 0px)')), baslik = capaPay(el, BASLIK_BOYU);
  const tam = konum - (baslik + seritBoy + SON_BOSLUK);
  const serit = konum - (seritBoy + SON_BOSLUK), yer = window.scrollY, hedef = yer + serit, maks = document.documentElement.scrollHeight - window.innerHeight;
  const panelAcik = !!document.querySelector('[data-kabuk-baslik] [aria-expanded="true"]');
  const gizli = serit > SAPMA && hedef >= ILK_GORUNUR && maks - hedef >= DIP && !panelAcik;
  return gizli ? serit : tam;
};

let oncekiIptal: (() => void) | null = null;

export const bolumeKaydir = (hedef: string | Element, ek: BolumeKaydirEk = {}): boolean => {
  if (typeof document === 'undefined') return false;
  const el: Element | null = typeof hedef !== 'string' ? hedef : (document.getElementById(hedef) || (() => { try { return document.querySelector(hedef); } catch { return null; } })());
  if (!el) return false;
  if (oncekiIptal) oncekiIptal();
  const k = kayanKap(el), az = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const dy = varisHesabi(el, k, ek), kap: HTMLElement | Window = k || window;
  /* Zamanlayıcı geç çalışabilir: bileşen sökülmüş (öğe belgeden çıkmış) ya da test/ortam kapanmış (document yok) ise sessizce biter (TSR-193). */
  const canli = () => typeof document !== 'undefined' && el.isConnected;
  let bitti = false; const zamanlar = new Set<ReturnType<typeof setTimeout>>(); const ugra = (f: () => void, ms: number) => { const t = setTimeout(() => { zamanlar.delete(t); f(); }, ms); zamanlar.add(t); };
  const sonlar: Array<() => void> = [];
  const iptal = () => { if (bitti) return; bitti = true; zamanlar.forEach(clearTimeout); zamanlar.clear(); for (const s of sonlar) { try { s(); } catch {} } sonlar.length = 0; if (oncekiIptal === iptal) oncekiIptal = null; };
  oncekiIptal = iptal;
  /* Kullanıcı kendisi kaydırırsa düzeltme iptal (tekerlek, dokunma, gezinme tuşları). */
  try {
    const kullanici = () => iptal(), tus = (e: KeyboardEvent) => { if (/^(Arrow|Page|Home|End|Space| )/.test(e.key || e.code || '')) iptal(); };
    document.addEventListener('wheel', kullanici, { capture: true, passive: true }); document.addEventListener('touchstart', kullanici, { capture: true, passive: true }); document.addEventListener('keydown', tus, true);
    sonlar.push(() => { document.removeEventListener('wheel', kullanici, { capture: true }); document.removeEventListener('touchstart', kullanici, { capture: true }); document.removeEventListener('keydown', tus, true); });
  } catch {}
  /* Hareket: tek çağrı. */
  const ani = az || !!ek.ani;
  if (Math.abs(dy) > 1) kap.scrollBy({ top: dy, behavior: ani ? 'auto' : 'smooth' });
  /* Bitişten sonra tek, anlık, yalnız sapma varsa düzeltme (başlık geçişi oturunca ölçülür). */
  const duzelt = () => {
    if (bitti) return; if (!canli()) { iptal(); return; }
    /* Yalnız aşağı hareketten sonra ve yalnız AŞAĞI yönde (hedef hâlâ fazla aşağıdaysa); yukarı doğru düzeltme yok: yukarı gitmek gizlenen başlığı geri açıp hedefi örter (TSR-324b). */
    try { const fark = el.getBoundingClientRect().top - ustuKapatan(k, el) - SON_BOSLUK; if (dy > 0 && fark > SAPMA) kap.scrollBy({ top: fark, behavior: 'auto' }); } catch {}
    iptal();
  };
  let bitisBasladi = false;
  const bitis = () => { if (bitti || bitisBasladi) return; bitisBasladi = true; /* kullanıcı dinleyicileri düzeltme anına dek açık kalır */ ugra(duzelt, OTURMA_MS); };
  /* scrollend varsa: kesin bitiş. */
  try { const se = () => bitis(); kap.addEventListener('scrollend', se, { once: true }); sonlar.push(() => kap.removeEventListener('scrollend', se)); } catch {}
  /* scrollend vermeyen tarayıcı için yedek: konum DURULMA_MS boyunca değişmediyse bitti say; en çok EN_COK_MS. */
  let son = konumOku(k), sabit = 0, gecen = 0;
  const yokla = () => { if (bitti || bitisBasladi) return; if (!canli()) { iptal(); return; } gecen += YOKLAMA_MS; const s = konumOku(k); if (Math.abs(s - son) > 0.5) { son = s; sabit = 0; } else sabit += YOKLAMA_MS; if (sabit >= DURULMA_MS || gecen >= EN_COK_MS) { bitis(); return; } ugra(yokla, YOKLAMA_MS); };
  ugra(yokla, YOKLAMA_MS);
  if (el.id) try { window.dispatchEvent(new CustomEvent('vh-bolum-git', { detail: { id: el.id } })); } catch {}
  const od = ek.odak; if (od) setTimeout(() => { if (!canli()) return; try { (od === true ? (el as HTMLElement) : od).focus({ preventScroll: true }); } catch {} }, 0);
  return true;
};
