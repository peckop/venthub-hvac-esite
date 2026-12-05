#!/usr/bin/env node
'use strict'
/**
 * DURUM DOSYASI ARŞİVİ — ARC-341 (OPS durum dosyası 1,5 MB / 177 blok; 5 Aralık 2026 ölçümü).
 *
 * 30 günden eski `## ` blokları aynı dizindeki `arsiv/<ad>-arsiv.md` dosyasına TAŞINIR (silme yok; önce arşive eklenir,
 * sonra asıl dosya yazılır). Alt klasör bilinçli: durum dosyası seçici (precompact-durum-kapisi) kökü ve `gunluk/`
 * klasörünü tarar, arşivi durum dosyası sanmaz. Başlıktaki tarih `YYYY-MM-DD` ya da "4 Ara" / "5 Aralık 2026" biçimindedir;
 * birden çoksa EN YENİSİ sayılır. Tarihsiz başlık BİR SONRAKİ tarihli bloğun tarihini alır (üst sınır: kuşkuda blok kalır);
 * ilk tarihliden önceki bloklar ve SON blok hiç taşınmaz. Dosyanın değişiklik zamanı korunur (bayatlık uyarısı bozulmasın).
 *
 *   node scripts/hijyen/durum-arsivle.cjs <dosya> [--gun=30] [--yaz]   (--yaz yoksa yalnız ölçer)
 *   node scripts/hijyen/durum-arsivle.cjs --olc <dizin>                (500 KB üstü .md dosyaları)
 */
const fs = require('node:fs')
const path = require('node:path')

const BUYUK_BAYT = 500 * 1024

const AYLAR = ['oca', 'şub', 'mar', 'nis', 'may', 'haz', 'tem', 'ağu', 'eyl', 'eki', 'kas', 'ara']
const AY_DESENI = /(?<!\d)(\d{1,2})\s+(ocak|oca|şubat|şub|mart|mar|nisan|nis|mayıs|may|haziran|haz|temmuz|tem|ağustos|ağu|eylül|eyl|ekim|eki|kasım|kas|aralık|ara)(?!\p{L})(?:\s+(\d{4}))?/gu

/** Başlık satırındaki en yeni tarih (ms) ya da null. Yılsız tarih bugünden ilerideyse geçen yıla sayılır. */
function baslikTarihi(satir, simdi) {
  const tarihler = [...satir.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)].map((m) => Date.UTC(+m[1], +m[2] - 1, +m[3]))
  for (const m of satir.toLocaleLowerCase('tr').matchAll(AY_DESENI)) {
    const ay = AYLAR.indexOf(m[2].slice(0, 3))
    let t = Date.UTC(m[3] ? +m[3] : new Date(simdi).getUTCFullYear(), ay, +m[1])
    if (!m[3] && t > simdi + 2 * 86400000) t = Date.UTC(new Date(simdi).getUTCFullYear() - 1, ay, +m[1])
    tarihler.push(t)
  }
  return tarihler.length ? Math.max(...tarihler) : null
}

/** SAF. Dönen `kalan + tasinan` blokları, sıra korunarak, asıl metnin tamamıdır. */
function ayir(metin, simdi, gun = 30) {
  const parcalar = metin.split(/^(?=## )/m)
  const bas = parcalar[0].startsWith('## ') ? '' : parcalar.shift()
  const esik = simdi - gun * 86400000
  const kendi = parcalar.map((blok) => baslikTarihi(blok.slice(0, blok.indexOf('\n') + 1 || blok.length), simdi))
  const ilk = kendi.findIndex((t) => t !== null)
  const etkin = [...kendi]
  for (let i = etkin.length - 2; i >= 0; i--) etkin[i] ??= etkin[i + 1]
  const kalan = []
  const tasinan = []
  const tarihsizTasinan = []
  parcalar.forEach((blok, i) => {
    const eski = ilk !== -1 && i >= ilk && etkin[i] !== null && etkin[i] < esik && i < parcalar.length - 1
    ;(eski ? tasinan : kalan).push(blok)
    if (eski && kendi[i] === null) tarihsizTasinan.push(blok.split('\n')[0])
  })
  return { bas, kalan, tasinan, tarihsizTasinan }
}

function arsivle(dosya, { simdi = Date.now(), gun = 30, yaz = false } = {}) {
  const once = fs.statSync(dosya)
  const { bas, kalan, tasinan, tarihsizTasinan } = ayir(fs.readFileSync(dosya, 'utf8'), simdi, gun)
  const arsiv = path.join(path.dirname(dosya), 'arsiv', path.basename(dosya, '.md') + '-arsiv.md')
  const sonuc = { tasinan: tasinan.length, kalan: kalan.length, arsiv, yazildi: false, tarihsizTasinan }
  if (!yaz || !tasinan.length) return sonuc
  fs.mkdirSync(path.dirname(arsiv), { recursive: true })
  const ek = tasinan.join('')
  const eskiArsiv = fs.existsSync(arsiv) ? fs.readFileSync(arsiv, 'utf8') : ''
  const ara = eskiArsiv && !eskiArsiv.endsWith('\n') ? '\n' : ''
  fs.appendFileSync(arsiv, ara + (ek.endsWith('\n') ? ek : ek + '\n'))
  if (fs.statSync(dosya).mtimeMs !== once.mtimeMs) {
    throw new Error('dosya bu sırada değişti; asıl dosyaya dokunulmadı (arşivde kopya oluştu), yeniden koş')
  }
  // geçici dosya + rename: yazma yarıda kalırsa asıl dosya boşalmaz
  const gecici = dosya + '.tmp'
  fs.writeFileSync(gecici, bas + kalan.join(''))
  fs.renameSync(gecici, dosya)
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
    if (r.tarihsizTasinan.length) {
      process.stdout.write(`tarihsiz başlıklı taşınacaklar (yazmadan önce bak):\n  ${r.tarihsizTasinan.join('\n  ')}\n`)
    }
  }
}

module.exports = { ayir, arsivle, buyukler }
