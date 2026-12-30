'use client'

/* Bölüme kaydır (11-28 TSR-84 · TSR-86 · TSR-324 · TSR-324b): sitede ve panelde tek kaydırma yardımcısı.
 * TSR-324 (hareket aşağı yukarı oynuyordu; OPS ölçümü 1604: scrollY 0→782→588→763, altı kaydırma çağrısı): yumuşak kaydırma sürerken
 * 520/900 ms zamanlayıcıları anlık düzeltme yapıyor, düzeltme yukarı gidince gizlenen başlığı geri çağırıp yeni düzeltme doğuruyordu.
 * Kural (Recep/OPS, tahmin ve sonradan düzeltme YOK):
 *  1. Başlarken site başlığına "gizle ve tut" denir (`vh-baslik-tut`, components/kabuk/baslik-gizleme.ts): başlık yön ne olursa olsun kapanır, hareket
 *     sırasında ve sonunda kapalı kalır; tutma yalnız kullanıcının KENDİ kaydırmasıyla (tekerlek, dokunma, tuş, kaydırma çubuğu) biter.
 *     İstisna (bugünkü kural kalır): varış sayfanın ilk 80 px'indeyse ya da başlıkta açık menü varsa başlık görünür kalır → pay başlığı da sayar.
 *  2. Varış = hedef − yapışık sekme şeridinin gerçek boyu (`[data-vh-serit]`, ölçülür) − 16. TEK `scrollBy`.
 *  3. Düzeltme yok: ne hareket sürerken ne bitince; zamanlayıcı, yoklama ve iptal mantığı yoktur. */

export interface BolumeKaydirEk { pay?: number; ani?: boolean; odak?: boolean | HTMLElement }

/** Başlık gizlenme kuralı (components/kabuk/baslik-gizleme.ts): ilk 80 px'te başlık görünür. */
const ILK_GORUNUR = 80;
const SON_BOSLUK = 16;
/** Başlığın tam boyu (olcu-koku.tsx `--kabuk-tam`); yalnız başlığın görünür kalacağı istisnada pay'a girer. */
const BASLIK_BOYU = 'var(--kabuk-tam, var(--kabuk-ust, 0px))';
/** Bölüm şeritlerinin işareti (SectionRail kökü): belge taranmaz, yalnız işaretliler ölçülür. */
const SERIT_SECICI = '[data-vh-serit]';
/** Başlık "gizle ve tut" olayı (baslik-gizleme.ts dinler). */
export const BASLIK_TUT_OLAYI = 'vh-baslik-tut';

export const kayanKap = (el: Element | null): HTMLElement | null => { let k: HTMLElement | null = el && el.parentElement; while (k && k !== document.body && k !== document.documentElement && !(/(auto|scroll)/.test(getComputedStyle(k).overflowY) && k.scrollHeight > k.clientHeight)) k = k.parentElement; return k && k !== document.body && k !== document.documentElement ? k : null; };

/** `--capa-pay` (başlığın tam boyu + şerit + 16) ya da verilen CSS uzunluğu, öğenin bağlamında ölçülür. */
export const capaPay = (el: Element, ifade = 'var(--capa-pay)'): number => { const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:' + ifade; (el.parentElement || document.body).appendChild(p); const h = p.offsetHeight; p.remove(); return h; };

/** Sayfadaki yapışık sekme şeridinin (işaretli; sticky ya da fixed) gerçek boyu; yoksa 0. Üst üste binenlerde en alttaki kenar. */
const yapisikSeritBoyu = (): number => {
  let yigin = 0;
  for (const s of document.querySelectorAll<HTMLElement>(SERIT_SECICI)) {
    const cs = getComputedStyle(s);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const boy = s.getBoundingClientRect().height;
    if (boy > 0) yigin = Math.max(yigin, boy);
  }
  return yigin;
};

export const bolumeKaydir = (hedef: string | Element, ek: BolumeKaydirEk = {}): boolean => {
  if (typeof document === 'undefined') return false;
  const el: Element | null = typeof hedef !== 'string' ? hedef : (document.getElementById(hedef) || (() => { try { return document.querySelector(hedef); } catch { return null; } })());
  if (!el) return false;
  const k = kayanKap(el), az = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const konum = el.getBoundingClientRect().top - (k ? k.getBoundingClientRect().top : 0);
  let dy: number, tut = false;
  if (ek.pay != null) dy = konum - ek.pay;
  else if (k) dy = konum - capaPay(el);
  else {
    const serit = yapisikSeritBoyu();
    dy = konum - (serit + SON_BOSLUK);
    const panelAcik = !!document.querySelector('[data-kabuk-baslik] [aria-expanded="true"]');
    if (window.scrollY + dy < ILK_GORUNUR || panelAcik) dy = konum - (capaPay(el, BASLIK_BOYU) + serit + SON_BOSLUK); /* başlık görünür kalacak: pay onu da sayar */
    else tut = true;
  }
  if (Math.abs(dy) > 1) {
    if (tut) { try { window.dispatchEvent(new CustomEvent(BASLIK_TUT_OLAYI, { detail: { tut: true } })); } catch {} }
    (k || window).scrollBy({ top: dy, behavior: az || ek.ani ? 'auto' : 'smooth' }); /* TEK çağrı: düzeltme yok */
  }
  if (el.id) try { window.dispatchEvent(new CustomEvent('vh-bolum-git', { detail: { id: el.id } })); } catch {}
  const od = ek.odak; if (od) setTimeout(() => { if (typeof document === 'undefined' || !el.isConnected) return; try { (od === true ? (el as HTMLElement) : od).focus({ preventScroll: true }); } catch {} }, 0);
  return true;
};
