// ALT-261 Dalga 0 parça A: tasarım sistemi token CSS'lerini yeni sitenin `styles/tokens/` klasörüne OLDUĞU GİBİ kopyalar.
// Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.6. Kaynak: depo dışı DS arşivi (acik/tasarim-sistemi).
//
// Kural: dosyalar elle yazılmaz ve elle düzenlenmez; değer emri kaynağa (Design) gider, bu betik yeniden koşulur.
// Tek dönüşüm: bildirim değerindeki HEX renk HSL'e çevrilir (CLAUDE.md kural 8). Yorumlar, seçiciler, `url(...)` ve
// tırnaklı metinler dokunulmaz; geri kalan her bayt kaynakla aynıdır (satır sonu LF'ye normalleşir). Çıktı kararlıdır:
// aynı kaynakla ikinci koşu aynı baytları verir ve `KAYNAK.json` içindeki özetler değişmez.
//
// Kullanım (depo kökünden):  node apps/site/scripts/token-kopyala.mjs --kaynak <acik/tasarim-sistemi yolu>
// `--denetle` verilirse dosya yazmaz; çıktının kaynakla bire bir aynı olup olmadığını söyler (çıkış kodu 0/1).
// Kaynak yolu bilinçli olarak varsayılansız: depo herkese açık, makineye özgü yol yazılmaz.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BETIK_DIZINI = path.dirname(fileURLToPath(import.meta.url))
const CIKTI_DIZINI = path.resolve(BETIK_DIZINI, '..', 'styles', 'tokens')
const MANIFEST_ADI = 'KAYNAK.json'

/** DS kökündeki üretilmiş token dosyası, çıktıda `ds-tokens.css` adıyla durur (globals.css'e ALINMAZ, bkz. globals.css). */
const DS_KOK_DOSYA = { kaynak: 'tokens.css', cikti: 'ds-tokens.css' }

const HEX_DESENI = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9A-Za-z_-])/g

/** Sayıyı en çok 1 ondalıkla yazar, sondaki sıfırı atar (renk.css biçimi: `197.9 81.5% 23.3%`). */
function sayi(deger, ondalik = 1) {
  return String(Number(deger.toFixed(ondalik)))
}

/**
 * `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` → `hsl(H S% L%)` ya da `hsl(H S% L% / A)`.
 * Kanal biçimi (`H S% L%`) değil tam renk üretir: `--durum-*-yazi` gibi bildirimler `var(--x)` ile doğrudan kullanılır.
 */
export function hexToHsl(hex) {
  let ham = hex.replace(/^#/, '')
  if (ham.length === 3 || ham.length === 4) ham = [...ham].map((k) => k + k).join('')
  if (ham.length !== 6 && ham.length !== 8) throw new Error(`Geçersiz HEX renk: ${hex}`)
  const r = parseInt(ham.slice(0, 2), 16) / 255
  const g = parseInt(ham.slice(2, 4), 16) / 255
  const b = parseInt(ham.slice(4, 6), 16) / 255
  const alfa = ham.length === 8 ? parseInt(ham.slice(6, 8), 16) / 255 : 1
  const enBuyuk = Math.max(r, g, b)
  const enKucuk = Math.min(r, g, b)
  const fark = enBuyuk - enKucuk
  const l = (enBuyuk + enKucuk) / 2
  let h = 0
  let s = 0
  if (fark !== 0) {
    s = fark / (1 - Math.abs(2 * l - 1))
    if (enBuyuk === r) h = ((g - b) / fark) % 6
    else if (enBuyuk === g) h = (b - r) / fark + 2
    else h = (r - g) / fark + 4
    h *= 60
    if (h < 0) h += 360
  }
  const kanallar = `${sayi(h)} ${sayi(s * 100)}% ${sayi(l * 100)}%`
  return alfa < 1 ? `hsl(${kanallar} / ${sayi(alfa, 3)})` : `hsl(${kanallar})`
}

/** Aynı uzunlukta bir maske üretir: yorum, `url(...)` ve tırnaklı metin boşluğa çevrilir (HEX aramasında görünmez). */
function maskele(metin) {
  const kapatici = /\/\*[\s\S]*?\*\/|url\([^)]*\)|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g
  return metin.replace(kapatici, (parca) => ' '.repeat(parca.length))
}

/**
 * Bildirim değerlerindeki HEX renkleri çevirir. Bildirim = `ad: değer` ve değerin `;` ya da `}` ile bitmesi
 * (seçicideki `a:hover #x {` gibi `{` ile biten kalıplar eşleşmez).
 */
export function hexleriCevir(css) {
  const maske = maskele(css)
  const bildirim = /([A-Za-z-][A-Za-z0-9-]*)(\s*:\s*)([^;{}]*?)(?=\s*[;}])/g
  const degisimler = []
  for (const eslesme of maske.matchAll(bildirim)) {
    const degerBaslangici = eslesme.index + eslesme[1].length + eslesme[2].length
    for (const hex of eslesme[3].matchAll(HEX_DESENI)) {
      const bas = degerBaslangici + hex.index
      degisimler.push({ bas, son: bas + hex[0].length, yeni: hexToHsl(hex[0]) })
    }
  }
  let sonuc = css
  for (const d of degisimler.sort((a, b) => b.bas - a.bas)) sonuc = sonuc.slice(0, d.bas) + d.yeni + sonuc.slice(d.son)
  return { css: sonuc, cevrilen: degisimler.length }
}

/** Yorumlar ve maskelenenler dışında HEX kalmış mı (kopya doğrulaması; testle aynı tanım). */
export function kalanHexler(css) {
  return [...maskele(css).matchAll(HEX_DESENI)].map((m) => m[0])
}

function ozet(metin) {
  return createHash('sha256').update(metin, 'utf8').digest('hex')
}

function oku(yol) {
  return fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
}

function adlar(css) {
  return new Set([...maskele(css).matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1]))
}

/** Kaynak dizininden {kaynakAd, ciktiAd, icerik, ...} listesi üretir; sıralama sabittir. */
export function dosyalariHazirla(kaynakDizini) {
  const kok = path.resolve(kaynakDizini)
  const tokenKlasoru = path.join(kok, 'tokens')
  if (!fs.existsSync(path.join(kok, DS_KOK_DOSYA.kaynak)) || !fs.existsSync(tokenKlasoru)) {
    throw new Error(`Kaynak dizini beklenen yapıda değil (tokens.css ve tokens/ yok): ${kok}`)
  }
  const girdiler = [{ kaynak: path.join(kok, DS_KOK_DOSYA.kaynak), kaynakAd: DS_KOK_DOSYA.kaynak, ciktiAd: DS_KOK_DOSYA.cikti }]
  for (const ad of fs.readdirSync(tokenKlasoru).filter((f) => f.endsWith('.css')).sort()) {
    girdiler.push({ kaynak: path.join(tokenKlasoru, ad), kaynakAd: `tokens/${ad}`, ciktiAd: ad })
  }
  return girdiler.map((g) => {
    const ham = oku(g.kaynak)
    const { css, cevrilen } = hexleriCevir(ham)
    return {
      kaynakAd: g.kaynakAd,
      ciktiAd: g.ciktiAd,
      icerik: css,
      cevrilen,
      kaynakOzeti: ozet(ham),
      ciktiOzeti: ozet(css),
      adSayisi: adlar(css).size,
    }
  })
}

export function manifestUret(dosyalar) {
  const birlesik = new Set()
  for (const d of dosyalar) if (d.ciktiAd !== DS_KOK_DOSYA.cikti) adlar(d.icerik).forEach((a) => birlesik.add(a))
  return {
    aciklama:
      'token-kopyala.mjs çıktısı. Dosyalar elle düzenlenmez: değer emri kaynağa (Design) gider, betik yeniden koşulur. Ölçen test: tokens.test.ts.',
    kaynakKlasoru: 'venthub-ds-kaynak-2026-12-10/acik/tasarim-sistemi',
    tumAdSayisi: birlesik.size,
    hexDonusen: dosyalar.reduce((t, d) => t + d.cevrilen, 0),
    dosyalar: dosyalar.map((d) => ({
      dosya: d.ciktiAd,
      kaynak: d.kaynakAd,
      adSayisi: d.adSayisi,
      hexDonusen: d.cevrilen,
      kaynakSha256: d.kaynakOzeti,
      ciktiSha256: d.ciktiOzeti,
    })),
  }
}

function yaz(cikti) {
  process.stdout.write(`${cikti}\n`)
}

function calistir(argumanlar) {
  const kIndeks = argumanlar.indexOf('--kaynak')
  const kaynak = kIndeks >= 0 ? argumanlar[kIndeks + 1] : undefined
  if (!kaynak) throw new Error('Kullanım: node apps/site/scripts/token-kopyala.mjs --kaynak <acik/tasarim-sistemi yolu> [--denetle]')
  const dosyalar = dosyalariHazirla(kaynak)
  const manifest = `${JSON.stringify(manifestUret(dosyalar), null, 2)}\n`
  const denetle = argumanlar.includes('--denetle')
  let farkli = 0
  if (!denetle) fs.mkdirSync(CIKTI_DIZINI, { recursive: true })
  const hedefler = [...dosyalar.map((d) => ({ ad: d.ciktiAd, icerik: d.icerik })), { ad: MANIFEST_ADI, icerik: manifest }]
  for (const h of hedefler) {
    const yol = path.join(CIKTI_DIZINI, h.ad)
    if (denetle) {
      const mevcut = fs.existsSync(yol) ? oku(yol) : null
      if (mevcut !== h.icerik) {
        farkli += 1
        yaz(`FARKLI ${h.ad}`)
      }
    } else {
      fs.writeFileSync(yol, h.icerik, 'utf8')
    }
  }
  const toplamHex = dosyalar.reduce((t, d) => t + d.cevrilen, 0)
  yaz(`${denetle ? 'denetim' : 'yazıldı'}: ${dosyalar.length} CSS + ${MANIFEST_ADI}; HEX çevrilen ${toplamHex}; farklı ${farkli}`)
  return farkli === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = calistir(process.argv.slice(2))
}
