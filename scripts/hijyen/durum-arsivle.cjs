#!/usr/bin/env node
'use strict'
/**
 * DURUM DOSYASI ARŞİVİ — ARC-341 (OPS durum dosyası 1,5 MB / 177 blok; 5 Aralık 2026 ölçümü).
 *
 * 30 günden eski `## ` blokları aynı dizindeki `arsiv/<ad>-arsiv.md` dosyasına TAŞINIR (silme yok; önce arşive eklenir,
 * sonra asıl dosya yazılır). Alt klasör bilinçli: durum dosyası seçici (precompact-durum-kapisi) kökü ve `gunluk/`
 * klasörünü tarar, arşivi durum dosyası sanmaz. Tarihsiz başlık bir önceki tarihli bloğun tarihini alır; ilk
 * tarihliden önceki bloklar ve SON blok hiç taşınmaz. Dosyanın değişiklik zamanı korunur (bayatlık uyarısı bozulmasın).
 *
 *   node scripts/hijyen/durum-arsivle.cjs <dosya> [--gun=30] [--yaz]   (--yaz yoksa yalnız ölçer)
 *   node scripts/hijyen/durum-arsivle.cjs --olc <dizin>                (500 KB üstü .md dosyaları)
 */
const fs = require('node:fs')
const path = require('node:path')

const BUYUK_BAYT = 500 * 1024

/** SAF. Dönen `kalan + tasinan` blokları, sıra korunarak, asıl metnin tamamıdır. */
function ayir(metin, simdi, gun = 30) {
  const parcalar = metin.split(/^(?=## )/m)
  const bas = parcalar[0].startsWith('## ') ? '' : parcalar.shift()
  const esik = simdi - gun * 86400000
  let tarih = null
  const kalan = []
  const tasinan = []
  parcalar.forEach((blok, i) => {
    const m = blok.slice(0, blok.indexOf('\n') + 1 || blok.length).match(/(\d{4})-(\d{2})-(\d{2})/)
    if (m) tarih = Date.UTC(+m[1], +m[2] - 1, +m[3])
    const eski = tarih !== null && tarih < esik && i < parcalar.length - 1
    ;(eski ? tasinan : kalan).push(blok)
  })
  return { bas, kalan, tasinan }
}

function arsivle(dosya, { simdi = Date.now(), gun = 30, yaz = false } = {}) {
  const once = fs.statSync(dosya)
  const { bas, kalan, tasinan } = ayir(fs.readFileSync(dosya, 'utf8'), simdi, gun)
  const arsiv = path.join(path.dirname(dosya), 'arsiv', path.basename(dosya, '.md') + '-arsiv.md')
  const sonuc = { tasinan: tasinan.length, kalan: kalan.length, arsiv, yazildi: false }
  if (!yaz || !tasinan.length) return sonuc
  fs.mkdirSync(path.dirname(arsiv), { recursive: true })
  const ek = tasinan.join('')
  fs.appendFileSync(arsiv, ek.endsWith('\n') ? ek : ek + '\n')
  if (fs.statSync(dosya).mtimeMs !== once.mtimeMs) {
    throw new Error('dosya bu sırada değişti; asıl dosyaya dokunulmadı (arşivde kopya oluştu), yeniden koş')
  }
  fs.writeFileSync(dosya, bas + kalan.join(''))
  fs.utimesSync(dosya, once.atime, once.mtime)
  return { ...sonuc, yazildi: true }
}

function buyukler(dizin) {
  return fs
    .readdirSync(dizin)
    .filter((a) => a.endsWith('.md'))
    .map((a) => ({ ad: a, bayt: fs.statSync(path.join(dizin, a)).size }))
    .filter((x) => x.bayt > BUYUK_BAYT)
    .sort((a, b) => b.bayt - a.bayt)
}

if (require.main === module) {
  const argv = process.argv.slice(2)
  const hedef = argv.find((a) => !a.startsWith('--'))
  if (!hedef) {
    process.stderr.write('kullanım: durum-arsivle.cjs <dosya> [--gun=30] [--yaz] | --olc <dizin>\n')
    process.exit(2)
  }
  if (argv.includes('--olc')) {
    const l = buyukler(hedef)
    process.stdout.write((l.map((x) => `${x.ad}\t${Math.round(x.bayt / 1024)} KB`).join('\n') || '500 KB üstü dosya yok') + '\n')
  } else {
    const gunArg = argv.find((a) => a.startsWith('--gun='))
    const gun = gunArg ? Number(gunArg.slice(6)) : 30
    if (!(gun >= 1)) {
      process.stderr.write('--gun en az 1 olmalı\n')
      process.exit(2)
    }
    const r = arsivle(hedef, { gun, yaz: argv.includes('--yaz') })
    process.stdout.write(`taşınacak ${r.tasinan} blok, kalan ${r.kalan} blok → ${r.arsiv}${r.yazildi ? ' (YAZILDI)' : ' (yazılmadı; --yaz ile taşır)'}\n`)
  }
}

module.exports = { ayir, arsivle, buyukler }
