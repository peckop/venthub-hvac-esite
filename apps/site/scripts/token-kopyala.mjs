// ALT-261 Dalga 0 parça A: tasarım sistemi token CSS'lerini yeni sitenin `styles/tokens/` klasörüne OLDUĞU GİBİ kopyalar.
// Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.6. Kaynak: depo dışı DS arşivi (acik/tasarim-sistemi) ve
// önizleme kopyasındaki panel prototipi (yalnız arşivin üstüne SADECE satır EKLEYEN dosyalar için).
//
// Kural: dosyalar elle yazılmaz ve elle düzenlenmez; değer emri kaynağa (Design) gider, bu betik yeniden koşulur.
// İki dönüşüm vardır, ikisi de KAYNAK.json'a yazılır:
//  1. Bildirim değerindeki HEX renk HSL'e çevrilir (CLAUDE.md kural 8).
//  2. Uzak (http/https) `@import` ifadeleri çıkarılır: yazı tipleri Google Fonts'tan çalışma zamanında istenmesin
//     (KVKK, CSP, görünür metin gecikmesi); yazı tipleri `next/font/google` ile derleme anında indirilip kendi
//     barındırmamızdan gelir (app/[lang]/layout.tsx, köprü: app/globals.css).
// Yorumlar, seçiciler, `url(...)` ve tırnaklı metinler dokunulmaz; geri kalan her bayt kaynakla aynıdır (satır sonu LF'ye
// normalleşir). Çıktı kararlıdır: aynı kaynakla ikinci koşu aynı baytları verir.
//
// Prototip kuralı (TSR-103, 11 Aralık): bir token dosyası prototipte arşivden FARKLIYSA ve fark yalnız EKLEMEYSE (arşivin
// her satırı prototipte aynı sırayla var, prototip daha uzun) prototip sürümü alınır (daha yeni); silme ya da değiştirme
// varsa arşiv alınır ve fark KAYNAK.json'da sayılarıyla durur.
//
// Kullanım (depo kökünden):
//   node apps/site/scripts/token-kopyala.mjs --kaynak <acik/tasarim-sistemi yolu> --prototip <site/panel yolu> [--denetle]
// `--denetle` dosya yazmaz; çıktının üretilecekle bire bir aynı olup olmadığını söyler (çıkış kodu 0/1).
// Yollar bilinçli olarak varsayılansız: depo herkese açık, makineye özgü yol yazılmaz.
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

/** Aynı uzunlukta bir maske üretir: yorum, `url(...)` ve tırnaklı metin boşluğa çevrilir (aramada görünmez). */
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

/**
 * Uzak (http/https) `@import` ifadelerini `;` dahil çıkarır. Yorumdaki `@import` ve yerel (göreli) içe alma dokunulmaz.
 * İfadenin sonu maskeden bulunur: Google adresindeki `;` (`wght@400;500`) url içinde olduğundan sayılmaz.
 */
export function uzakImportlariCikar(css) {
  const maske = maskele(css)
  const araliklar = []
  for (const eslesme of maske.matchAll(/@import\b/g)) {
    const son = maske.indexOf(';', eslesme.index)
    if (son < 0) continue
    if (/https?:\/\//.test(css.slice(eslesme.index, son + 1))) araliklar.push([eslesme.index, son + 1])
  }
  let sonuc = css
  for (const [bas, son] of araliklar.reverse()) sonuc = sonuc.slice(0, bas) + sonuc.slice(son)
  return { css: sonuc, kaldirilan: araliklar.length }
}

/** Yorumlar ve maskelenenler dışında HEX kalmış mı (kopya doğrulaması; testle aynı tanım). */
export function kalanHexler(css) {
  return [...maskele(css).matchAll(HEX_DESENI)].map((m) => m[0])
}

/**
 * `prototip`, `arsiv`'in üstüne yalnız satır EKLİYOR mu? Arşivin her satırı prototipte aynı sırayla bulunmalı ve
 * prototip daha uzun olmalı. Eklenen satırların (1 tabanlı) numaraları da döner.
 */
export function yalnizEkleme(arsiv, prototip) {
  const a = arsiv.split('\n')
  const p = prototip.split('\n')
  let i = 0
  const eklenen = []
  p.forEach((satir, indeks) => {
    if (i < a.length && satir === a[i]) i += 1
    else eklenen.push(indeks + 1)
  })
  return { ekleme: i === a.length && p.length > a.length, eklenen }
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

function satirKumesi(metin) {
  return new Set(metin.split('\n'))
}

/** Kaynak seçimi: arşiv esastır; prototip yalnız "arşiv + eklenen satırlar" ise alınır. */
function kaynakSec(arsivYolu, prototipYolu) {
  const arsiv = oku(arsivYolu)
  if (!prototipYolu || !fs.existsSync(prototipYolu)) return { metin: arsiv, tur: 'arsiv', prototip: null }
  const prototip = oku(prototipYolu)
  if (prototip === arsiv) return { metin: arsiv, tur: 'arsiv', prototip: 'ayni' }
  const { ekleme, eklenen } = yalnizEkleme(arsiv, prototip)
  if (ekleme) {
    return { metin: prototip, tur: 'prototip', prototip: `yalnız ekleme: ${eklenen.length} satır eklendi (prototip satır ${eklenen.join(', ')})` }
  }
  const arsivKume = satirKumesi(arsiv)
  const prototipKume = satirKumesi(prototip)
  const arsivdeOlmayan = [...prototipKume].filter((s) => !arsivKume.has(s)).length
  const prototipteOlmayan = [...arsivKume].filter((s) => !prototipKume.has(s)).length
  return {
    metin: arsiv,
    tur: 'arsiv',
    prototip: `ekleme değil (arşivde olmayan ${arsivdeOlmayan} satır, prototipte olmayan ${prototipteOlmayan} satır): arşiv alındı`,
  }
}

/** Kaynak dizinlerinden {kaynakAd, ciktiAd, icerik, ...} listesi üretir; sıralama sabittir. */
export function dosyalariHazirla(kaynakDizini, prototipDizini) {
  const kok = path.resolve(kaynakDizini)
  const tokenKlasoru = path.join(kok, 'tokens')
  if (!fs.existsSync(path.join(kok, DS_KOK_DOSYA.kaynak)) || !fs.existsSync(tokenKlasoru)) {
    throw new Error(`Kaynak dizini beklenen yapıda değil (tokens.css ve tokens/ yok): ${kok}`)
  }
  const prototipKlasoru = path.join(path.resolve(prototipDizini), 'tokens')
  if (!fs.existsSync(prototipKlasoru)) throw new Error(`Prototip dizininde tokens/ yok: ${path.resolve(prototipDizini)}`)
  const girdiler = [{ arsiv: path.join(kok, DS_KOK_DOSYA.kaynak), prototip: null, kaynakAd: DS_KOK_DOSYA.kaynak, ciktiAd: DS_KOK_DOSYA.cikti }]
  for (const ad of fs.readdirSync(tokenKlasoru).filter((f) => f.endsWith('.css')).sort()) {
    girdiler.push({ arsiv: path.join(tokenKlasoru, ad), prototip: path.join(prototipKlasoru, ad), kaynakAd: `tokens/${ad}`, ciktiAd: ad })
  }
  return girdiler.map((g) => {
    const secim = kaynakSec(g.arsiv, g.prototip)
    const importsiz = uzakImportlariCikar(secim.metin)
    const { css, cevrilen } = hexleriCevir(importsiz.css)
    return {
      kaynakAd: g.kaynakAd,
      ciktiAd: g.ciktiAd,
      icerik: css,
      cevrilen,
      kaldirilanImport: importsiz.kaldirilan,
      kaynakTuru: secim.tur,
      prototipDurumu: secim.prototip,
      kaynakOzeti: ozet(secim.metin),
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
      'token-kopyala.mjs çıktısı. Dosyalar elle düzenlenmez: değer emri kaynağa (Design) gider, betik yeniden koşulur. Ölçen test: tokens.test.ts. Dönüşümler: (1) HEX renk HSL olur; (2) uzak @import (Google Fonts) çıkarıldı, yazı tipleri next/font ile kendi barındırmamızdan gelir.',
    arsivKlasoru: 'venthub-ds-kaynak-2026-12-10/acik/tasarim-sistemi',
    prototipKlasoru: 'ops653 önizleme kopyası site/panel (yalnız arşivin üstüne SADECE satır ekleyen dosyalarda kaynak)',
    tumAdSayisi: birlesik.size,
    hexDonusen: dosyalar.reduce((t, d) => t + d.cevrilen, 0),
    kaldirilanImport: dosyalar.reduce((t, d) => t + d.kaldirilanImport, 0),
    dosyalar: dosyalar.map((d) => ({
      dosya: d.ciktiAd,
      kaynak: d.kaynakAd,
      kaynakTuru: d.kaynakTuru,
      ...(d.prototipDurumu && d.prototipDurumu !== 'ayni' ? { prototip: d.prototipDurumu } : {}),
      adSayisi: d.adSayisi,
      hexDonusen: d.cevrilen,
      kaldirilanImport: d.kaldirilanImport,
      kaynakSha256: d.kaynakOzeti,
      ciktiSha256: d.ciktiOzeti,
    })),
  }
}

function yaz(cikti) {
  process.stdout.write(`${cikti}\n`)
}

function arguman(argumanlar, ad) {
  const indeks = argumanlar.indexOf(ad)
  return indeks >= 0 ? argumanlar[indeks + 1] : undefined
}

function calistir(argumanlar) {
  const kaynak = arguman(argumanlar, '--kaynak')
  const prototip = arguman(argumanlar, '--prototip')
  if (!kaynak || !prototip) {
    throw new Error('Kullanım: node apps/site/scripts/token-kopyala.mjs --kaynak <acik/tasarim-sistemi yolu> --prototip <site/panel yolu> [--denetle]')
  }
  const dosyalar = dosyalariHazirla(kaynak, prototip)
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
  const toplamImport = dosyalar.reduce((t, d) => t + d.kaldirilanImport, 0)
  const prototipten = dosyalar.filter((d) => d.kaynakTuru === 'prototip').map((d) => d.ciktiAd)
  yaz(
    `${denetle ? 'denetim' : 'yazıldı'}: ${dosyalar.length} CSS + ${MANIFEST_ADI}; HEX çevrilen ${toplamHex}; uzak @import çıkarılan ${toplamImport}; prototipten: ${prototipten.join(', ') || '-'}; farklı ${farkli}`,
  )
  return farkli === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = calistir(process.argv.slice(2))
}
