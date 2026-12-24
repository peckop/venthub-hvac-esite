/**
 * Hücre metninden sayı çözme ve sütun toplamı (şartname LM-2, LB-3, LB-4). Saf; DOM yok.
 * Toplam YALNIZ bütün dolu hücreler aynı birimde sayıysa yazılır; biri sayı değilse ya da birim farklıysa `null` (gösterilmez).
 */

export type ListeDili = 'tr' | 'en'

export interface CozulenSayi {
  deger: number
  /** Birim (₺, TL, $, €, kg…); yoksa boş. */
  birim: string
  /** Birim sayıdan önce mi (₺1.250) sonra mı (1.250 ₺). */
  birimOnde: boolean
}

const TARIH = /^\d{1,2}\.\d{1,2}\.\d{4}/
const SAYI = /[-+]?\d[\d.,]*/
const BIRIM_EN_UZUN = 4

/** "-", "–", "—" ve boş: değer yok (toplamda atlanır). */
export function bosHucreMi(metin: string): boolean {
  const t = metin.trim()
  return t === '' || t === '-' || t === '–' || t === '—'
}

/**
 * TR: nokta binlik, virgül ondalık; EN: tersi. Yalnız dilin BİNLİK ayracı varsa (ondalık ayraç yok) kural:
 *  - ayraçtan sonra hep tam 3 hane gelen gruplar (`1.234`, `12.345.678`) → binlik (`1.234` = 1234);
 *  - tek ayraç ve ardından 1-2 hane (`2.5`, `2.50`; ör. "2.5 kW") → ondalık (2,5);
 *  - başka her biçim (`1.2345`, `1.2.3`, `12.34.567`) belirsizdir → sayı değil (`null`), toplam yazılmaz ve Excel'e sayı gitmez.
 * Her iki ayraç da varsa ondalık ayraç son ayraçtır (`1.234,5` = 1234,5).
 */
const binlikGruplu = (s: string, binlik: string): boolean => new RegExp(`^\\d{1,3}(?:\\${binlik}\\d{3})+$`).test(s)
const binlikOndalik = (s: string, binlik: string): boolean => new RegExp(`^\\d+\\${binlik}\\d{1,2}$`).test(s)

function ayristir(parca: string, dil: ListeDili): number | null {
  const binlik = dil === 'tr' ? '.' : ','
  const ondalik = dil === 'tr' ? ',' : '.'
  let s = parca
  const isaret = s.startsWith('-') ? -1 : 1
  if (s.startsWith('-') || s.startsWith('+')) s = s.slice(1)
  if (s.endsWith(binlik) || s.endsWith(ondalik)) s = s.slice(0, -1)
  const ondalikSayisi = s.split(ondalik).length - 1
  if (ondalikSayisi > 1) return null
  if (ondalikSayisi === 0 && s.includes(binlik)) {
    if (binlikGruplu(s, binlik)) return isaret * Number(s.split(binlik).join(''))
    if (binlikOndalik(s, binlik)) return isaret * Number(s.replace(binlik, '.'))
    return null
  }
  if (ondalikSayisi === 1 && s.includes(binlik) && !binlikGruplu(s.slice(0, s.indexOf(ondalik)), binlik)) return null
  const [tam = '', kesir = ''] = s.split(ondalik)
  const tamTemiz = tam.split(binlik).join('')
  if (!/^\d+$/.test(tamTemiz) || (kesir !== '' && !/^\d+$/.test(kesir))) return null
  const deger = Number(kesir === '' ? tamTemiz : `${tamTemiz}.${kesir}`)
  return Number.isFinite(deger) ? isaret * deger : null
}

export function sayiCoz(metin: string, dil: ListeDili = 'tr'): CozulenSayi | null {
  const t = metin.trim()
  if (bosHucreMi(t) || t.includes('%') || TARIH.test(t)) return null
  const eslesme = SAYI.exec(t)
  if (eslesme === null) return null
  const deger = ayristir(eslesme[0], dil)
  if (deger === null) return null
  const once = t.slice(0, eslesme.index).trim()
  const sonra = t.slice(eslesme.index + eslesme[0].length).trim()
  // Birim yalnız bir yanda olur; iki yanda metin varsa sayı değil.
  if (once !== '' && sonra !== '') return null
  const birim = once !== '' ? once : sonra
  if (birim.length > BIRIM_EN_UZUN || /\d/.test(birim)) return null
  return { deger, birim, birimOnde: once !== '' }
}

/** Sayıyı yerel biçimde yazar: tam sayıysa ondalıksız, değilse en çok iki ondalık. */
export function sayiYaz(deger: number, dil: ListeDili = 'tr'): string {
  return new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(deger)
}

export function birimliYaz(deger: number, birim: string, birimOnde: boolean, dil: ListeDili = 'tr'): string {
  const yazi = sayiYaz(deger, dil)
  if (birim === '') return yazi
  return birimOnde ? `${birim}${yazi}` : `${yazi} ${birim}`
}

export interface SutunToplami {
  toplam: number
  birim: string
  birimOnde: boolean
  yazi: string
}

/** LB-4: dolu hücrelerin hepsi aynı birimde sayıysa toplam; aksi halde null. Hiç sayı yoksa null. */
export function sutunToplami(hucreler: readonly string[], dil: ListeDili = 'tr'): SutunToplami | null {
  let toplam = 0
  let birim: string | null = null
  let birimOnde = false
  let adet = 0
  for (const h of hucreler) {
    if (bosHucreMi(h)) continue
    const s = sayiCoz(h, dil)
    if (s === null) return null
    if (birim === null) {
      birim = s.birim
      birimOnde = s.birimOnde
    } else if (s.birim !== birim) {
      return null
    }
    toplam += s.deger
    adet += 1
  }
  if (adet === 0 || birim === null) return null
  return { toplam, birim, birimOnde, yazi: birimliYaz(toplam, birim, birimOnde, dil) }
}
