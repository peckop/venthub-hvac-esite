#!/usr/bin/env node
'use strict'

/**
 * BENZER BETİK ARAMASI (ARC-444, OPS-911): yeni bir betik için depodaki en yakın betikleri bulur ve gösterir.
 * Amaç betik SAYISINI sınırlamak değildir; var olanı geliştirmek yerine benzerinin yazılmasını görünür kılmaktır.
 *
 * SKOR (eşik ÖLÇÜMDEN çıkar, bu dosyada uydurulmaz; `ESIK` ölçüm belgesine bağlıdır):
 *   icerik : yeni betiğin normalleştirilmiş satırlarının adaydaki oranı (kapsama). Kopyala-değiştir betiği yakalar.
 *   baslik : ilk yorum bloğunun sözcük kümesi Jaccard.
 *   ad     : sayılar atılmış dosya adı kalıbı eşitse 1 (ktl210-yaz.mjs ~ ktl215-yaz.mjs).
 *   skor   : en büyük iki bileşenin ağırlıklı toplamı değil, `icerik` birincil; diğerleri bilgi satırıdır.
 *
 * KULLANIM: node scripts/hijyen/benzer-betik.cjs <yeni-betik-yolu> [--taban <ref>] [--json] [--ilk N]
 *   --taban : adaylar bu ref'in ağacından okunur (varsayılan HEAD); yeni betiğin kendisi aday sayılmaz.
 * Salt-okuma: yalnız `git ls-tree` ve `git cat-file`; dosya yazmaz, çıkış hep 0 (bilgi aracı).
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const BETIK_UZANTI = /\.(?:cjs|mjs|js|ts|py|sh)$/
// Evren: betik dizinleri; testler ve üretilmiş dosyalar aday değildir (ARC-444 kapsamı).
const EVREN = /^(?:scripts|tools|\.claude\/hooks)\//
const HARIC = /(?:\/__tests__\/|\.test\.|\.spec\.|\/node_modules\/)/

function git(args, kok, ek = {}) {
  return execFileSync('git', ['-C', kok, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...ek })
}

/** @returns {string[]} ref ağacındaki aday betik yolları */
function adayYollari(ref, kok) {
  return git(['ls-tree', '-r', '--name-only', ref], kok)
    .split('\n')
    .filter((y) => y && BETIK_UZANTI.test(y) && EVREN.test(y) && !HARIC.test(y))
}

function normalSatirlar(metin) {
  const set = new Set()
  for (const ham of metin.replace(/\r/g, '').split('\n')) {
    let s = ham.trim()
    if (!s || /^(?:\/\/|\/\*|\*|#!|#|'use strict')/.test(s)) continue
    s = s.replace(/\d+/g, '0').replace(/\s+/g, ' ')
    if (s.length < 6) continue // `}` `)` `]` gibi ortak satırlar skoru şişirmesin
    set.add(s)
  }
  return set
}

function baslikSozcukleri(metin) {
  const m = metin.replace(/\r/g, '').match(/^(?:#![^\n]*\n)?\s*(?:'use strict'\s*\n)?\s*(\/\*[\s\S]*?\*\/|(?:\/\/[^\n]*\n)+)/)
  const kume = new Set()
  if (!m) return kume
  for (const s of m[1].toLocaleLowerCase('tr').split(/[^a-zçğıöşü]+/)) if (s.length > 3) kume.add(s)
  return kume
}

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0
  let k = 0
  for (const x of a) if (b.has(x)) k++
  return k / (a.size + b.size - k)
}

function adKalibi(yol) {
  return path.posix.basename(yol).replace(/\d+/g, '')
}

/** İki betik metni arasında bileşen skorları. */
function karsilastir(yeni, aday) {
  const a = normalSatirlar(yeni.metin)
  const b = normalSatirlar(aday.metin)
  let k = 0
  for (const x of a) if (b.has(x)) k++
  return {
    icerik: a.size === 0 ? 0 : k / a.size,
    baslik: jaccard(baslikSozcukleri(yeni.metin), baslikSozcukleri(aday.metin)),
    ad: adKalibi(yeni.yol) === adKalibi(aday.yol) ? 1 : 0,
    klasor: path.posix.dirname(yeni.yol) === path.posix.dirname(aday.yol) ? 1 : 0,
  }
}

/**
 * @param {{yol:string, metin:string}} yeni
 * @param {{yol:string, metin:string}[]} adaylar yeni betiğin kendisi çıkarılmış olmalı
 * @param {number} [ilk]
 */
function enYakin(yeni, adaylar, ilk = 3) {
  return adaylar
    .map((a) => ({ yol: a.yol, ...karsilastir(yeni, a) }))
    .sort((x, y) => y.icerik - x.icerik || y.baslik - x.baslik || y.ad - x.ad || y.klasor - x.klasor || (x.yol < y.yol ? -1 : 1))
    .slice(0, ilk)
}

/** ref ağacındaki adayları okur (yol → metin); blob başına tek okuma. */
function adaylariOku(ref, kok, haric) {
  const cikti = []
  for (const y of adayYollari(ref, kok)) {
    if (y === haric) continue
    try {
      cikti.push({ yol: y, metin: git(['show', ref + ':' + y], kok) })
    } catch {
      /* okunamayan aday atlanır: sessiz kaçırma değil, aramanın kapsamı daralır */
    }
  }
  return cikti
}

function satir(s) {
  return `${s.yol}  icerik=${s.icerik.toFixed(2)} baslik=${s.baslik.toFixed(2)} ad=${s.ad} klasor=${s.klasor}`
}

function main(argv) {
  const yol = argv.find((a) => !a.startsWith('--'))
  if (!yol) {
    process.stdout.write('kullanim: node scripts/hijyen/benzer-betik.cjs <yeni-betik-yolu> [--taban <ref>] [--json] [--ilk N]\n')
    return
  }
  const val = (ad, d) => (argv.includes(ad) ? argv[argv.indexOf(ad) + 1] : d)
  const kok = path.resolve(__dirname, '..', '..')
  const ref = val('--taban', 'HEAD')
  const ilk = Number(val('--ilk', 3)) || 3
  const goreli = path.relative(kok, path.resolve(yol)).replace(/\\/g, '/')
  const yeni = { yol: goreli, metin: fs.readFileSync(path.resolve(yol), 'utf8') }
  const sonuc = enYakin(yeni, adaylariOku(ref, kok, goreli), ilk)
  if (argv.includes('--json')) process.stdout.write(JSON.stringify({ yeni: goreli, taban: ref, enYakin: sonuc }) + '\n')
  else process.stdout.write(`[benzer-betik] ${goreli} (taban ${ref}) en yakın ${sonuc.length}:\n` + sonuc.map((s) => '  ' + satir(s)).join('\n') + '\n')
}

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    process.stdout.write('[benzer-betik] ÖLÇÜLEMEDİ: ' + (e instanceof Error ? e.message : String(e)) + '\n')
  }
  process.exit(0)
}

module.exports = { adayYollari, normalSatirlar, baslikSozcukleri, karsilastir, enYakin, adaylariOku, adKalibi, EVREN, HARIC }
