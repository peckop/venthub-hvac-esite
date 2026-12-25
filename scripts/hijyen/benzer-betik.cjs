#!/usr/bin/env node
'use strict'

/**
 * BENZER BETİK KAPISI (ARC-444, OPS-911): PR yeni bir betik eklediğinde depodaki en yakın betikleri bulur ve gösterir.
 * Amaç betik SAYISINI sınırlamak değildir (sayı tavanı YOK); var olanı geliştirmek yerine benzerinin yazılmasını
 * görünür kılmaktır. Eşikler ÖLÇÜMDEN çıktı: docs/audits/benzer-betik-olcumu-2026-12-25.md (25 çiftlik kör etiketleme).
 *
 * SKOR: `icerik` = yeni betiğin normalleştirilmiş satırlarının adaydaki oranı (kapsama). `baslik`, `ad`, `klasor` bilgidir.
 * KIRMIZI (yalnız birleştirme ritüelinde): en yakın betiğin `icerik >= 0,6` VE yeni betik >= 30 normalleştirilmiş satır.
 * Geçiş: var olanı geliştir YA DA PR gövdesinde `Benzer: <dosya> · neden geliştirilmedi: <gerekçe>` (dosya, ilk üç adaydan
 * biri olmalı: yazan kişi benzerine baktığını göstersin). 0,3-0,6 arası yalnız BİLGİ satırıdır. CI yalnız bilgi verir.
 * YASAK KURAL (Katalog D1d): `benzer-betik-kurallari.json` içindeki satırlar benzerlikten bağımsız çalışır
 * (dizin deseni + yazım bayrağı regex'i + muaf liste); satırı kural sahibi ekler, kapı tek.
 *
 * KULLANIM:
 *   node scripts/hijyen/benzer-betik.cjs <yeni-betik-yolu> [--taban <ref>] [--json] [--ilk N]   (elle arama, her zaman çıkış 0)
 *   node scripts/hijyen/benzer-betik.cjs --pr <N> [--depo sahip/ad] [--taban origin/master]    (ritüel/CI: çıkış 1 = KIRMIZI)
 * Salt-okuma; fail-open: ölçülemezse "ÖLÇÜLEMEDİ" yazar, çıkış 0 (yeşil sayılmaz, satır ortada kalır).
 * Vana: VENTHUB_BENZER_BETIK_KAPAT=1.
 */

const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const KOK = path.resolve(__dirname, '..', '..')
const ESIK = { kirmizi: 0.6, bilgi: 0.3, minSatir: 30 }
const BETIK_UZANTI = /\.(?:cjs|mjs|js|ts|py|sh)$/
// Evren: betik dizinleri; testler ve üretilmiş dosyalar aday değildir.
const EVREN = /^(?:scripts|tools|\.claude\/hooks)\//
const HARIC = /(?:\/__tests__\/|\.test\.|\.spec\.|\/node_modules\/)/
const KURAL_DOSYASI = path.join(__dirname, 'benzer-betik-kurallari.json')

const git = (args, kok = KOK) => execFileSync('git', ['-C', kok, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, windowsHide: true })

function betikMi(yol) {
  return BETIK_UZANTI.test(yol) && EVREN.test(yol) && !HARIC.test(yol)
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
  const m = metin.replace(/\r/g, '').match(/^(?:#![^\n]*\n)?\s*(?:'use strict'\s*\n)?\s*(\/\*[\s\S]*?\*\/|(?:(?<!:)\/\/[^\n]*\n)+)/)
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

const adKalibi = (yol) => path.posix.basename(yol).replace(/\d+/g, '')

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

/** En yakın `ilk` aday (içerik kapsamasına göre; eşitlikte başlık, ad, klasör). */
function enYakin(yeni, adaylar, ilk = 3) {
  return adaylar
    .filter((a) => a.yol !== yeni.yol)
    .map((a) => ({ yol: a.yol, ...karsilastir(yeni, a) }))
    .sort((x, y) => y.icerik - x.icerik || y.baslik - x.baslik || y.ad - x.ad || y.klasor - x.klasor || (x.yol < y.yol ? -1 : 1))
    .slice(0, ilk)
}

/** Karar: en yakın betik ve kırmızı mı. Saf fonksiyon (eşikler ESIK). */
function degerlendir(yeni, adaylar, ilk = 3) {
  const en = enYakin(yeni, adaylar, ilk)
  const satirSayisi = normalSatirlar(yeni.metin).size
  const ilkAday = en[0]
  const kirmizi = !!ilkAday && ilkAday.icerik >= ESIK.kirmizi && satirSayisi >= ESIK.minSatir
  const bilgi = !kirmizi && !!ilkAday && ilkAday.icerik >= ESIK.bilgi
  return { yol: yeni.yol, satirSayisi, en, kirmizi, bilgi }
}

const yuzde = (x) => Math.round(x * 100) + '%'

/** Kırmızı mesajı: benzeyen dosyanın adı ve kapsama oranı (yazan kişi doğrudan onu geliştirsin). */
function kirmiziMesaji(d) {
  const a = d.en[0]
  return (
    `[benzer-betik] KIRMIZI ${d.yol}: satırlarının ${yuzde(a.icerik)}'i ${a.yol} içinde zaten var (yeni betik ${d.satirSayisi} satır; eşik ${yuzde(ESIK.kirmizi)} ve ${ESIK.minSatir} satır). ` +
    `Önce ${a.yol} dosyasını geliştir (parametre/ortak motor). Gerçekten ayrı iş ise PR gövdesine tek satır yaz: ` +
    `"Benzer: ${a.yol} · neden geliştirilmedi: <gerekçe>". En yakın üçü: ${d.en.map((e) => `${e.yol} (${yuzde(e.icerik)})`).join(', ')}.`
  )
}

function bilgiSatiri(d) {
  return `[benzer-betik] bilgi ${d.yol} (${d.satirSayisi} satır): en yakın ${d.en.map((e) => `${e.yol} (${yuzde(e.icerik)})`).join(', ')}`
}

/** PR gövdesinde `Benzer: <dosya> · neden geliştirilmedi: <gerekçe>`; dosya ilk üç adaydan biri, gerekçe içerikli olmalı. */
function benzerSatiriGecerli(govde, d) {
  if (typeof govde !== 'string') return false
  // Satır başına, uzunluk tavanıyla (iç içe niceleyici geri izleme riski yok: uzun satır geçersiz).
  const re = /^[ \t>*-]*Benzer[ \t]*:[ \t]*([^\n·|]+?)[ \t]*[·|][ \t]*neden[ \t]+geli[sş]tirilmedi[ \t]*:[ \t]*([^\n]*)$/i
  for (const satir of govde.split(/\r?\n/)) {
    if (satir.length > 500) continue
    const m = re.exec(satir)
    if (!m) continue
    const dosya = m[1].trim().replace(/^`|`$/g, '')
    const gerekce = m[2].trim()
    if (gerekce.length < 8 || /^(?:yok|-|\.+|n\/a|none)$/i.test(gerekce)) continue
    const aday = d.en.some((e) => e.yol === dosya || path.posix.basename(e.yol) === path.posix.basename(dosya))
    if (aday) return true
  }
  return false
}

/** Yasak kural satırları (Katalog D1d): benzerlikten bağımsız; yeni betik dizin desenine uyar ve yazım bayrağı taşırsa kırmızı. */
function yasakKurallari(dosya = KURAL_DOSYASI) {
  try {
    const j = JSON.parse(fs.readFileSync(dosya, 'utf8'))
    return Array.isArray(j.yasakYazici) ? j.yasakYazici : []
  } catch {
    return []
  }
}

function yasakKontrol(yeni, kurallar) {
  const ihlaller = []
  for (const k of kurallar) {
    try {
      if (!new RegExp(k.dizin).test(yeni.yol)) continue
      if ((k.muaf || []).includes(yeni.yol)) continue
      if (!new RegExp(k.yazimBayragi).test(yeni.metin)) continue
      ihlaller.push(`[benzer-betik] KIRMIZI ${yeni.yol}: ${k.neden || 'bu dizinde yeni yazıcı betik eklenemez'} (kural: ${k.dizin}; muaf listesi: benzer-betik-kurallari.json)`)
    } catch {
      /* bozuk kural satırı kapıyı çökertmez; satır atlanır */
    }
  }
  return ihlaller
}

/** ref ağacındaki aday betikleri tek `cat-file --batch` ile okur. */
function adaylariOku(ref, kok = KOK) {
  const girdi = git(['ls-tree', '-r', ref], kok)
    .split('\n')
    .filter(Boolean)
    .map((s) => {
      const [meta, yol] = s.split('\t')
      return { yol, sha: meta.split(' ')[2] }
    })
    .filter((a) => betikMi(a.yol))
  const r = spawnSync('git', ['-C', kok, 'cat-file', '--batch'], { input: girdi.map((a) => a.sha).join('\n') + '\n', maxBuffer: 1024 * 1024 * 1024 })
  if (r.status !== 0) throw new Error('git cat-file başarısız')
  const b = r.stdout
  const cikti = []
  let o = 0
  for (const a of girdi) {
    const nl = b.indexOf(10, o)
    const [, tip, boyut] = b.toString('utf8', o, nl).split(' ')
    const n = Number(boyut)
    cikti.push({ yol: a.yol, metin: tip === 'blob' ? b.toString('utf8', nl + 1, nl + 1 + n) : '' })
    o = nl + 1 + n + 1
  }
  return cikti
}

function val(argv, ad, d) {
  return argv.includes(ad) ? argv[argv.indexOf(ad) + 1] : d
}

/** --pr: PR'ın EKLEDİĞİ betikler (gh api files, status=added) ve gövde; içerik PR başından okunur. */
function prKontrol(argv, ghFn) {
  const pr = val(argv, '--pr')
  if (!/^\d+$/.test(String(pr))) throw new Error('--pr sayısal olmalı')
  const depo = val(argv, '--depo', 'peckop/venthub-hvac-esite')
  const taban = val(argv, '--taban', 'origin/master')
  const gh = ghFn || ((a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 60000 }))
  const dosyalar = JSON.parse(gh(['api', `repos/${depo}/pulls/${pr}/files`, '--paginate', '--jq', '[.[]|{f:.filename,s:.status}]']).replace(/\]\s*\[/g, ','))
  const eklenen = dosyalar.filter((d) => d.s === 'added' && betikMi(d.f)).map((d) => d.f)
  const gorunum = JSON.parse(gh(['pr', 'view', String(pr), '--repo', depo, '--json', 'body,headRefOid']))
  const govde = gorunum.body || ''
  const head = gorunum.headRefOid
  const satirlar = []
  let kirmizi = false
  if (eklenen.length === 0) return { satirlar: ['[benzer-betik] PR yeni betik eklemiyor: kontrol yok'], kirmizi }
  const adaylar = adaylariOku(taban)
  const kurallar = yasakKurallari()
  for (const f of eklenen) {
    // Dosya başına hata kurulmuş kırmızıyı silmez; ölçülemeyen dosya yeşil sayılmaz ama satır olarak görünür.
    try {
      const yol = f.split('/').map(encodeURIComponent).join('/')
      // Ham ortam türü: 1 MB üstü dosyada contents JSON'u içerik vermez (encoding "none"); PR yazarı bununla kapıyı atlatamasın.
      const metin = gh(['api', '-H', 'Accept: application/vnd.github.raw+json', `repos/${depo}/contents/${yol}?ref=${encodeURIComponent(head)}`])
      if (!metin) throw new Error('içerik boş döndü')
      const yeni = { yol: f, metin }
      for (const ihlal of yasakKontrol(yeni, kurallar)) { satirlar.push(ihlal); kirmizi = true }
      const d = degerlendir(yeni, adaylar)
      if (d.kirmizi) {
        if (benzerSatiriGecerli(govde, d)) satirlar.push(`[benzer-betik] ${f}: benzerlik ${yuzde(d.en[0].icerik)} (${d.en[0].yol}); PR gövdesinde geçerli "Benzer:" satırı var, geçiyor.`)
        else { satirlar.push(kirmiziMesaji(d)); kirmizi = true }
      } else satirlar.push(bilgiSatiri(d))
    } catch (e) {
      satirlar.push(`[benzer-betik] ÖLÇÜLEMEDİ ${f}: ${e instanceof Error ? e.message : String(e)} (yeşil sayılmaz)`)
    }
  }
  return { satirlar, kirmizi }
}

function main(argv) {
  if (process.env.VENTHUB_BENZER_BETIK_KAPAT === '1') return process.stdout.write('[benzer-betik] vana kapalı (VENTHUB_BENZER_BETIK_KAPAT=1)\n')
  if (argv.includes('--pr')) {
    let s
    try {
      s = prKontrol(argv)
    } catch (e) {
      return process.stdout.write('[benzer-betik] ÖLÇÜLEMEDİ: ' + (e instanceof Error ? e.message : String(e)) + ' (yeşil sayılmaz; elle: node scripts/hijyen/benzer-betik.cjs <dosya>)\n')
    }
    process.stdout.write(s.satirlar.join('\n') + '\n')
    if (s.kirmizi) process.exitCode = 1
    return
  }
  const yol = argv.find((a) => !a.startsWith('--'))
  if (!yol) return process.stdout.write('kullanim: node scripts/hijyen/benzer-betik.cjs <yeni-betik-yolu> [--taban <ref>] [--json] [--ilk N] | --pr <N>\n')
  const ilk = Number(val(argv, '--ilk', 3)) || 3
  const goreli = path.relative(KOK, path.resolve(yol)).replace(/\\/g, '/')
  const yeni = { yol: goreli, metin: fs.readFileSync(path.resolve(yol), 'utf8') }
  const d = degerlendir(yeni, adaylariOku(val(argv, '--taban', 'HEAD')), ilk)
  if (argv.includes('--json')) process.stdout.write(JSON.stringify(d) + '\n')
  else process.stdout.write((d.kirmizi ? kirmiziMesaji(d) : bilgiSatiri(d)) + '\n')
}

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    process.stdout.write('[benzer-betik] ÖLÇÜLEMEDİ: ' + (e instanceof Error ? e.message : String(e)) + '\n')
  }
}

module.exports = {
  ESIK, EVREN, HARIC, betikMi, normalSatirlar, baslikSozcukleri, karsilastir, enYakin, degerlendir, kirmiziMesaji, bilgiSatiri,
  benzerSatiriGecerli, yasakKurallari, yasakKontrol, adaylariOku, adKalibi, prKontrol,
}
