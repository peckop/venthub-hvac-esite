/* svgTemizle — ModuleShell simgesi için SVG güvenlik süzgeci (TSR-105 güvenlik).
 * Simge dosyası fetch ile alınıp satır içine basılır (dangerouslySetInnerHTML); gelen metin basılmadan önce buradan geçer.
 * Yol yalnız aynı kaynaktaki .svg olabilir; içerik izin listesiyle süzülür (betik, foreignObject, on* öznitelikleri, dış adres yok). */

const SVG_AD = 'http://www.w3.org/2000/svg';

const IZINLI = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
  'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'title', 'desc', 'use',
]);

/** Simge yolu: '/' ile başlar, '//' ile başlamaz, '..' ve ters eğik çizgi içermez, '.svg' ile biter. */
export function svgYoluGecerli(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  if (!src.startsWith('/') || src.startsWith('//')) return false;
  if (src.includes('..') || src.includes('\\')) return false;
  let cozulmus = src;
  try { cozulmus = decodeURIComponent(src); } catch { return false; }
  if (cozulmus.includes('..') || cozulmus.includes('\\') || cozulmus.startsWith('//')) return false;
  return src.endsWith('.svg');
}

const DIS_URL = /url\(\s*['"]?\s*(?!#)/i;
const BETIK = /(?:javascript|vbscript|data)\s*:|expression\s*\(/i;

function oznitelikSuz(el: Element): void {
  for (const a of Array.from(el.attributes)) {
    const ad = a.name.toLowerCase();
    const deger = a.value.replace(/[\u0000- ]+/g, '');
    const href = ad === 'href' || ad === 'xlink:href' || ad.endsWith(':href');
    if (ad.startsWith('on')) el.removeAttribute(a.name);
    else if (href && !deger.startsWith('#')) el.removeAttribute(a.name); /* yalnız yerel #başvuru kalır; harici adres ve javascript: gider */
    else if (BETIK.test(deger) || DIS_URL.test(deger)) el.removeAttribute(a.name);
  }
}

function dugumSuz(el: Element): void {
  for (const n of Array.from(el.childNodes)) {
    /* yorum, CDATA ve işlem talimatı düğümleri düşer (mutasyon XSS); yalnız eleman ve metin kalır */
    if (n.nodeType === 3) continue;
    if (n.nodeType !== 1) { n.parentNode?.removeChild(n); continue; }
    const c = n as Element;
    if (c.namespaceURI !== SVG_AD || !IZINLI.has(c.localName)) { c.remove(); continue; }
    oznitelikSuz(c);
    dugumSuz(c);
  }
}

/** SVG metnini süzer; kök <svg> değilse ya da ayrıştırılamazsa boş döner. */
export function svgTemizle(metin: string): string {
  if (typeof metin !== 'string' || metin === '' || typeof DOMParser === 'undefined') return '';
  let belge: Document;
  try { belge = new DOMParser().parseFromString(metin, 'image/svg+xml'); } catch { return ''; }
  const kok = belge.documentElement;
  if (!kok || belge.getElementsByTagName('parsererror').length > 0) return '';
  if (kok.namespaceURI !== SVG_AD || kok.localName !== 'svg') return '';
  oznitelikSuz(kok);
  dugumSuz(kok);
  return new XMLSerializer().serializeToString(kok);
}
