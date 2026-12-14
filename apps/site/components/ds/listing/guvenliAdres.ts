/**
 * Kullanıcı verisinden gelen adres ve görsel adresleri için şema kontrolü (TSR-111). Arşivde yoktu: `href` doğrudan yazılıyor,
 * görsel adresi `url(...)` içine tırnaksız ekleniyordu.
 */
const DENETIM_KARAKTERI = /[\u0000- \u007f]/g
const SEMA = /^([a-z][a-z0-9+.-]*):/i
const IZINLI_ADRES = new Set(['http', 'https', 'mailto', 'tel'])

const sema = (adres: string): string | null => SEMA.exec(adres.replace(DENETIM_KARAKTERI, ''))?.[1]?.toLowerCase() ?? null

/** `//host` ve tarayıcının aynı saydığı ters bölü biçimleri: şemasız ama başka siteye gider. */
const PROTOKOL_GORELI = /^[\\/]{2}/

/** Göreli adres ya da http, https, mailto, tel; diğer her şey (`//host` dahil) `undefined`. */
export function guvenliAdres(adres: string | null | undefined): string | undefined {
  if (!adres || PROTOKOL_GORELI.test(adres.replace(DENETIM_KARAKTERI, ''))) return undefined
  const s = sema(adres)
  return s === null || IZINLI_ADRES.has(s) ? adres : undefined
}

/** CSS `background-image` değeri: göreli, http, https, blob ya da data:image adresi tırnaklı `url("…")`; diğerleri `none`. */
export function guvenliGorselCss(adres: string | null | undefined): string {
  if (!adres) return 'none'
  const s = sema(adres)
  const izinli = s === null || s === 'http' || s === 'https' || s === 'blob' || (s === 'data' && /^\s*data:image\//i.test(adres))
  return izinli ? 'url("' + adres.replace(/["\\\n\r\f]/g, (c) => encodeURIComponent(c)) + '")' : 'none'
}
