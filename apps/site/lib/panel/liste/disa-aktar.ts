import { sayiCoz, type ListeDili } from './sayi'
import type { MotorSutunu } from './tipler'

/**
 * Dışa aktarma (şartname LK-9, LM-8, LB-5; OPS kararları D-3 ve 24 Aralık koruma öneki). Saf; paket eklenmedi.
 *  - CSV: ayraç `;`, UTF-8 BOM, her hücre tırnaklı, tırnak çiftlenir (Excel TR açar). İşlem (eylem) sütunu DAHİL (prototip).
 *  - XLSX: tek sayfa, kütüphanesiz OOXML + sıkıştırmasız ZIP; sayfa adı ≤31 karakter, özel karakter çıkarılır; sağa yaslı sütunda
 *    sayı ayrıştırılabiliyorsa sayı hücresi ve BİRİM BAŞLIĞA ("Tutar (₺)"); ilk satır başlık. İşlem sütunu ATLANIR (prototip).
 *  - Formül koruması: `=`, `+`, `-`, `@` ile başlayan METİN hücresine `'` öneki (CSV ve Excel); sayı hücreleri etkilenmez.
 * Bu dosyada DOM, `Blob` ya da indirme yoktur; indirme `components/panel/liste/indir.ts`'dedir.
 */

/** Tetikleyici baştaki boşluk/kontrol karakterlerinden (\t \r \n \s \u0000-\u001F \uFEFF) sonra da aranır; tam genişlikli varyantlar dahil. */
// eslint-disable-next-line no-control-regex
const FORMUL_BASLANGICI = /^[\s\u0000-\u001F\uFEFF]*[=+\-@＝＋－＠]/

/** Baştan sona yalnız işaretli/işaretsiz sayı (birim, boşluk, ek karakter yok). */
const TAM_SAYI = /^[-+]?\d[\d.,]*$/

/** Sağa yaslı sütunda gerçekten sayı olan hücre (birimi `=A` gibi bir formül parçası olmayan). Metin hücresi sayılmaz. */
function sayiHucresiMi(metin: string, hiza: 'sol' | 'sag' | undefined, dil: ListeDili): boolean {
  if (hiza !== 'sag') return false
  const s = sayiCoz(metin, dil)
  if (s === null) return false
  // Tetikleyiciyle (=, +, -, @, tab, CR…) başlayan hücre YALNIZ tam bir sayıysa ("-2", "+2,5", "-1.234,5") sayı sayılır; "-2+x" gibi
  // sayı + artık olan her şey metindir ve önek alır (sayiCoz sondaki "+x"i birim sayardı).
  if (FORMUL_BASLANGICI.test(metin)) return TAM_SAYI.test(metin) && s.birim === ''
  return !(s.birimOnde && FORMUL_BASLANGICI.test(s.birim))
}

/** Metin hücresini formül enjeksiyonuna karşı korur; `sayi` true ise dokunulmaz. */
export function formulKoru(metin: string, sayi = false): string {
  return !sayi && FORMUL_BASLANGICI.test(metin) ? `'${metin}` : metin
}

const csvHucre = (metin: string): string => `"${metin.replace(/"/g, '""')}"`

export function csvUret<T>(sutunlar: readonly MotorSutunu<T>[], kayitlar: readonly T[], dil: ListeDili = 'tr'): string {
  const satir = (hucreler: string[]): string => hucreler.map(csvHucre).join(';')
  const baslik = satir(sutunlar.map((s) => formulKoru(s.ad)))
  const govde = kayitlar.map((k) =>
    satir(
      sutunlar.map((s) => {
        const m = s.metin(k)
        return formulKoru(m, sayiHucresiMi(m, s.hiza, dil))
      }),
    ),
  )
  return `\uFEFF${[baslik, ...govde].join('\r\n')}\r\n`
}

/* ───────── XLSX ───────── */

const XML_YASAK = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g
const xmlKacis = (m: string): string =>
  m
    .replace(XML_YASAK, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** 0 → A, 25 → Z, 26 → AA … */
export function sutunHarfi(i: number): string {
  let s = ''
  let n = i
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}

/** Excel sayfa adı: ≤31 karakter, `[]:*?/\` çıkarılır; boş kalırsa "Liste". */
export function sayfaAdiTemizle(ad: string): string {
  const t = ad.replace(/[[\]:*?/\\]/g, '').trim().slice(0, 31)
  return t === '' ? 'Liste' : t
}

interface SutunPlani {
  baslik: string
  sayisal: boolean
}

/** Sağa yaslı sütun sayısal sayılır: dolu hücrelerin hepsi sayı ve (varsa) aynı birimde. Birim başlığa eklenir. */
function sutunPlani<T>(s: MotorSutunu<T>, kayitlar: readonly T[], dil: ListeDili): SutunPlani {
  if (s.hiza !== 'sag') return { baslik: s.ad, sayisal: false }
  const birimler = new Set<string>()
  let sayi = 0
  for (const k of kayitlar) {
    const m = s.metin(k).trim()
    if (m === '' || m === '-' || m === '–' || m === '—') continue
    const c = sayiCoz(m, dil)
    if (c === null || !sayiHucresiMi(m, s.hiza, dil)) continue
    birimler.add(c.birim)
    sayi += 1
  }
  if (sayi === 0 || birimler.size !== 1) return { baslik: s.ad, sayisal: false }
  const [birim = ''] = [...birimler]
  return { baslik: birim === '' ? s.ad : `${s.ad} (${birim})`, sayisal: true }
}

function sayfaXml<T>(sutunlar: readonly MotorSutunu<T>[], kayitlar: readonly T[], dil: ListeDili): string {
  const planlar = sutunlar.map((s) => sutunPlani(s, kayitlar, dil))
  const metinHucre = (ref: string, m: string, stil: number): string =>
    `<c r="${ref}" t="inlineStr"${stil === 0 ? '' : ` s="${stil}"`}><is><t xml:space="preserve">${xmlKacis(m)}</t></is></c>`
  const satirlar: string[] = []
  satirlar.push(`<row r="1">${sutunlar.map((_, c) => metinHucre(`${sutunHarfi(c)}1`, formulKoru(planlar[c]?.baslik ?? ''), 1)).join('')}</row>`)
  kayitlar.forEach((k, r) => {
    const no = r + 2
    const hucreler = sutunlar.map((s, c) => {
      const ref = `${sutunHarfi(c)}${no}`
      const m = s.metin(k)
      if (m === '') return ''
      if (planlar[c]?.sayisal === true && sayiHucresiMi(m, s.hiza, dil)) {
        const v = sayiCoz(m, dil)?.deger
        if (v !== undefined) return `<c r="${ref}"><v>${String(v)}</v></c>`
      }
      return metinHucre(ref, formulKoru(m), 0)
    })
    satirlar.push(`<row r="${no}">${hucreler.join('')}</row>`)
  })
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${satirlar.join('')}</sheetData></worksheet>`
}

const STILLER_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
  '</styleSheet>'

const ICERIK_TURLERI_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'

const KOK_ILISKI_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'

const KITAP_ILISKI_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'

const kitapXml = (sayfaAdi: string): string =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlKacis(sayfaAdi)}" sheetId="1" r:id="rId1"/></sheets></workbook>`

/* ───────── ZIP (sıkıştırmasız) ───────── */

let crcTablo: Uint32Array | null = null
function tablo(): Uint32Array {
  if (crcTablo !== null) return crcTablo
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  crcTablo = t
  return t
}

export function crc32(veri: Uint8Array): number {
  const t = tablo()
  let c = 0xffffffff
  for (const b of veri) c = (t[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipDosyasi {
  ad: string
  veri: Uint8Array
}

/** Sıkıştırmasız (stored) ZIP; dosya adları UTF-8 (bayrak 0x0800); zaman damgası sabit (1980-01-01), çıktı belirleyicidir. */
export function zipSakla(dosyalar: readonly ZipDosyasi[]): Uint8Array {
  const kodla = new TextEncoder()
  const adlar = dosyalar.map((d) => kodla.encode(d.ad))
  const crcler = dosyalar.map((d) => crc32(d.veri))
  const yerelBoyut = dosyalar.reduce((t, d, i) => t + 30 + (adlar[i]?.length ?? 0) + d.veri.length, 0)
  const merkezBoyut = dosyalar.reduce((t, _, i) => t + 46 + (adlar[i]?.length ?? 0), 0)
  const cikti = new Uint8Array(yerelBoyut + merkezBoyut + 22)
  const dv = new DataView(cikti.buffer)
  let yaz = 0
  const ofsetler: number[] = []
  dosyalar.forEach((d, i) => {
    const ad = adlar[i] ?? new Uint8Array()
    ofsetler.push(yaz)
    dv.setUint32(yaz, 0x04034b50, true)
    dv.setUint16(yaz + 4, 20, true)
    dv.setUint16(yaz + 6, 0x0800, true)
    dv.setUint16(yaz + 8, 0, true)
    dv.setUint16(yaz + 10, 0, true)
    dv.setUint16(yaz + 12, 0x0021, true)
    dv.setUint32(yaz + 14, crcler[i] ?? 0, true)
    dv.setUint32(yaz + 18, d.veri.length, true)
    dv.setUint32(yaz + 22, d.veri.length, true)
    dv.setUint16(yaz + 26, ad.length, true)
    dv.setUint16(yaz + 28, 0, true)
    cikti.set(ad, yaz + 30)
    cikti.set(d.veri, yaz + 30 + ad.length)
    yaz += 30 + ad.length + d.veri.length
  })
  const merkezBasi = yaz
  dosyalar.forEach((d, i) => {
    const ad = adlar[i] ?? new Uint8Array()
    dv.setUint32(yaz, 0x02014b50, true)
    dv.setUint16(yaz + 4, 20, true)
    dv.setUint16(yaz + 6, 20, true)
    dv.setUint16(yaz + 8, 0x0800, true)
    dv.setUint16(yaz + 10, 0, true)
    dv.setUint16(yaz + 12, 0, true)
    dv.setUint16(yaz + 14, 0x0021, true)
    dv.setUint32(yaz + 16, crcler[i] ?? 0, true)
    dv.setUint32(yaz + 20, d.veri.length, true)
    dv.setUint32(yaz + 24, d.veri.length, true)
    dv.setUint16(yaz + 28, ad.length, true)
    dv.setUint16(yaz + 30, 0, true)
    dv.setUint16(yaz + 32, 0, true)
    dv.setUint16(yaz + 34, 0, true)
    dv.setUint16(yaz + 36, 0, true)
    dv.setUint32(yaz + 38, 0, true)
    dv.setUint32(yaz + 42, ofsetler[i] ?? 0, true)
    cikti.set(ad, yaz + 46)
    yaz += 46 + ad.length
  })
  dv.setUint32(yaz, 0x06054b50, true)
  dv.setUint16(yaz + 4, 0, true)
  dv.setUint16(yaz + 6, 0, true)
  dv.setUint16(yaz + 8, dosyalar.length, true)
  dv.setUint16(yaz + 10, dosyalar.length, true)
  dv.setUint32(yaz + 12, yaz - merkezBasi, true)
  dv.setUint32(yaz + 16, merkezBasi, true)
  dv.setUint16(yaz + 20, 0, true)
  return cikti
}

/** İşlem (eylem) sütunu Excel'e yazılmaz (LK-9, prototip :90). */
export function excelUret<T>(sutunlar: readonly MotorSutunu<T>[], kayitlar: readonly T[], sayfaAdi: string, dil: ListeDili = 'tr'): Uint8Array {
  const yazilan = sutunlar.filter((s) => s.eylem !== true)
  const kodla = new TextEncoder()
  const parca = (ad: string, icerik: string): ZipDosyasi => ({ ad, veri: kodla.encode(icerik) })
  return zipSakla([
    parca('[Content_Types].xml', ICERIK_TURLERI_XML),
    parca('_rels/.rels', KOK_ILISKI_XML),
    parca('xl/workbook.xml', kitapXml(sayfaAdiTemizle(sayfaAdi))),
    parca('xl/_rels/workbook.xml.rels', KITAP_ILISKI_XML),
    parca('xl/styles.xml', STILLER_XML),
    parca('xl/worksheets/sheet1.xml', sayfaXml(yazilan, kayitlar, dil)),
  ])
}

/** `<liste>.csv` / `<liste>.xlsx`; liste adı dosya sistemi için temizlenir. */
export function dosyaAdi(liste: string, uzanti: 'csv' | 'xlsx'): string {
  const t = liste.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '')
  return `${t === '' ? 'liste' : t}.${uzanti}`
}
