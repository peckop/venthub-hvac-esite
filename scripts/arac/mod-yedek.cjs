#!/usr/bin/env node
'use strict'
/**
 * DEPO DIŞI YEDEK (ARC-134 mod deposu + ARC-253 ölçüm arşivi; tek mekanizma). Her hedef kendi git deposudur ve özel uzak
 * depoya `yedek` dalına itilir: ~/mods → peckop/venthub-mods, ~/VentHub-Olcum-Arsiv → peckop/venthub-olcum-arsiv (özel;
 * arama/GSC verisi genel depoya girmez). Sır kalıbı görülürse commit atılmaz. Yeniden üretilebilir büyük kopyalar hedefin
 * kendi .gitignore'unda dışarıdadır.
 *
 *   node scripts/arac/mod-yedek.cjs                  → bütün hedefler: commit (değişiklik varsa) + itme + durum dosyası
 *   node scripts/arac/mod-yedek.cjs --hedef olcum    → tek hedef (mods | olcum)
 *   node scripts/arac/mod-yedek.cjs --tetik          → yalnız son yedeği 24 saatten eski ve son denemesi 10 dk'dan eski hedefler
 *   node scripts/arac/mod-yedek.cjs --yerel          → itme yok (deneme)
 *   node scripts/arac/mod-yedek.cjs --yas            → son yedek zamanları
 *
 * TETİK (ARC-253): hafiza-yedek.cjs SessionStart'ta `--tetik` ile kopuk süreç başlatır. Zamanlayıcı YOK (karar 53); 15 Kasım'dan
 * 8 Aralık'a kadar mod yedeği bu yüzden hiç alınmamıştı (betik vardı, tetiği yoktu). Vana: VENTHUB_ARSIV_YEDEK_KAPAT=1.
 *
 * Durum: ~/.claude/mod-durum/<hedef durum dosyası> { ozet, seviye, saat, sonYedek, sonDeneme } — kokpit mod-yedek.json okur.
 * Ortam: MODS_DIZINI, OLCUM_ARSIV_DIZINI, MOD_DURUM_DIZINI.
 * Çıkış: 0 yedeklendi / değişiklik yok / tetik gerekmedi · 1 sır kalıbı / hata · 2 uzak yok (en kötü hedefin kodu).
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { sirKalibiVar } = require('../hijyen/hafiza-yedek.cjs')

const UZAK_DAL = 'yedek'
const TETIK_YAS_SN = 24 * 3600
const DENEME_ARALIGI_SN = 600

const HEDEFLER = {
  mods: { dizin: () => process.env.MODS_DIZINI || path.join(os.homedir(), 'mods'), durum: 'mod-yedek.json', ad: 'mod yedeği', mesaj: 'mod yedek' },
  olcum: {
    dizin: () => process.env.OLCUM_ARSIV_DIZINI || path.join(os.homedir(), 'VentHub-Olcum-Arsiv'),
    durum: 'olcum-arsiv-yedek.json',
    ad: 'ölçüm arşivi yedeği',
    mesaj: 'olcum arsiv yedek',
  },
}

function modsDizini() {
  return HEDEFLER.mods.dizin()
}
function durumDosyasi(hedef = 'mods') {
  return path.join(process.env.MOD_DURUM_DIZINI || path.join(os.homedir(), '.claude', 'mod-durum'), HEDEFLER[hedef].durum)
}
function git(dir, args, ms = 20000) {
  // maxBuffer: varsayılan 1 MiB, ölçüm arşivinin günlük farkı bunu aşıyor (ENOBUFS → yedek kalıcı düşer; ARC-253 denetçi ENGEL-1).
  // GIT_TERMINAL_PROMPT=0: belirteç düşerse kimlik sorusunda askıda kalmaz, hata verir.
  return execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    timeout: ms,
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  })
}

// hafiza-yedek'in listesi .md hafıza için yazıldı; ölçüm arşivi için ek tam-değer kalıpları (ARC-253 denetçi ÇEKİNCE-4).
// AIza kasıtlı olarak yok: arşivde kazınmış üçüncü taraf sayfalarda herkese açık Maps anahtarları var, yedeği sonsuza dek kilitlerdi.
const EK_SIR_KALIBI = /(-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|sb_secret_[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{30,}|1\/\/0[A-Za-z0-9_-]{40,})/

/** Farkta sır kalıbı tutan ilk dosyanın adı; yoksa null. */
function sirliDosya(fark) {
  for (const parca of String(fark).split(/^diff --git /m)) {
    const eklenen = parca
      .split('\n')
      .filter((x) => x.startsWith('+') && !x.startsWith('+++'))
      .join('\n')
    if (sirKalibiVar(eklenen) || EK_SIR_KALIBI.test(eklenen)) {
      // Ad `+++ b/<ad>` satırından (boşluklu ad bütün kalır); fark core.quotepath=false ile alınır (ASCII dışı ad tırnaksız).
      const m = /^\+\+\+ b\/(.+)$/m.exec(parca)
      return m ? m[1].trim() : '?'
    }
  }
  return null
}

/** Durum dosyası başına kilit: iki pencere aynı anda açılırsa tek süreç yedekler (ARC-253 denetçi ÇEKİNCE-3). */
const KILIT_TTL_SN = 900
function kilitAl(hedef) {
  const f = durumDosyasi(hedef) + '.kilit'
  for (let i = 0; i < 2; i++) {
    try {
      fs.mkdirSync(path.dirname(f), { recursive: true })
      fs.closeSync(fs.openSync(f, 'wx'))
      return f
    } catch (e) {
      if (!e || e.code !== 'EEXIST') return '' // kilit dosyası yazılamıyor: kilitsiz sürer (fail-open)
      try {
        // Bayatlık gerçek saate göre (dosya mtime'ı gerçek saattir; simdi testte sabitlenebilir).
        if ((Date.now() - fs.statSync(f).mtimeMs) / 1000 < KILIT_TTL_SN) return null
        fs.unlinkSync(f) // bayat kilit (çöken süreç)
      } catch {
        return null
      }
    }
  }
  return null
}
function kilitBirak(f) {
  if (!f) return
  try {
    fs.unlinkSync(f)
  } catch {
    /* zaten yok */
  }
}

function durumOku(hedef) {
  try {
    return JSON.parse(fs.readFileSync(durumDosyasi(hedef), 'utf8')) || {}
  } catch {
    return {}
  }
}
function durumYaz(hedef, alanlar, simdi) {
  const hh = String(simdi.getHours()).padStart(2, '0') + ':' + String(simdi.getMinutes()).padStart(2, '0')
  try {
    fs.mkdirSync(path.dirname(durumDosyasi(hedef)), { recursive: true })
    fs.writeFileSync(durumDosyasi(hedef), JSON.stringify({ ...durumOku(hedef), ...alanlar, saat: hh }))
  } catch {
    /* durum yazılamazsa yedek yine geçerli */
  }
}

/** Saf karar: son yedek yoksa ya da 24 saatten eskiyse VE son deneme 10 dk'dan eskiyse yedek alınır. */
function tetikKarar({ sonYedek, sonDeneme, simdi }) {
  const yas = (iso) => (iso && !Number.isNaN(Date.parse(iso)) ? (simdi.getTime() - Date.parse(iso)) / 1000 : null)
  const yedekYasi = yas(sonYedek)
  const denemeYasi = yas(sonDeneme)
  if (denemeYasi !== null && denemeYasi < DENEME_ARALIGI_SN) return false
  return yedekYasi === null || yedekYasi >= TETIK_YAS_SN
}

/** @returns {{ durum: 'yok-depo'|'yok-uzak'|'yerel'|'sir-kalibi'|'commit'|'hata', push?: boolean, mesaj?: string, dosya?: string }} */
function yedekle({ dir = modsDizini(), push = true, simdi = new Date(), mesaj = 'mod yedek' } = {}) {
  try {
    if (!fs.existsSync(path.join(dir, '.git'))) return { durum: 'yok-depo' }
    if (push && git(dir, ['remote']).trim() === '') return { durum: 'yok-uzak' }
    git(dir, ['add', '-A'])
    if (git(dir, ['diff', '--cached', '--name-only']).trim() !== '') {
      const dosya = sirliDosya(git(dir, ['-c', 'core.quotepath=false', 'diff', '--cached', '-U0'], 60000))
      if (dosya) {
        git(dir, ['reset', '-q'])
        return { durum: 'sir-kalibi', mesaj: dosya, dosya }
      }
      git(dir, ['commit', '-q', '-m', mesaj + ' ' + simdi.toISOString().slice(0, 16) + 'Z'])
    }
    if (!push) return { durum: 'yerel', push: false }
    // Deny satırı push + master eşleşmesini keser (OPS 14 Kasım): yerel yedek dalı HEAD'e eşitlenir, o dal itilir; push satırında master ya da iki nokta yok.
    // Yedek dalı zaten checkout'taysa branch -f hata verir; o durumda dal HEAD'dir, eşitlemeye gerek yok.
    if (git(dir, ['branch', '--show-current']).trim() !== UZAK_DAL) git(dir, ['branch', '-f', UZAK_DAL, 'HEAD'])
    git(dir, ['push', '-q', 'origin', UZAK_DAL], 120000)
    return { durum: 'commit', push: true }
  } catch (e) {
    // execFileSync'te e.message komut satırıdır; sebep stderr'dedir (ARC-253 denetçi ÇEKİNCE-5).
    const stderr = String((e && e.stderr) || '')
      .split('\n')
      .find((x) => x.trim())
    return { durum: 'hata', mesaj: String(stderr || (e && e.code) || (e && e.message) || e).trim().slice(0, 160) }
  }
}

function hedefYedekle(hedef, { push, simdi }) {
  const h = HEDEFLER[hedef]
  durumYaz(hedef, { sonDeneme: simdi.toISOString() }, simdi)
  const r = yedekle({ dir: h.dizin(), push, simdi, mesaj: h.mesaj })
  if (r.durum === 'commit') durumYaz(hedef, { seviye: 'iyi', ozet: h.ad + ' alındı', sonYedek: simdi.toISOString() }, simdi)
  else if (r.durum === 'yerel') durumYaz(hedef, { seviye: 'uyari', ozet: h.ad + ' yalnız yerel commit (itilmedi)' }, simdi)
  else durumYaz(hedef, { seviye: 'hata', ozet: h.ad + ' ALINAMADI: ' + r.durum + (r.mesaj ? ' (' + r.mesaj.slice(0, 80) + ')' : '') }, simdi)
  return r
}

function kos(argv, { simdi = new Date(), yaz = (s) => process.stdout.write(s) } = {}) {
  const i = argv.indexOf('--hedef')
  const secilen = i >= 0 ? argv[i + 1] : null
  if (secilen && !HEDEFLER[secilen]) {
    yaz('bilinmeyen hedef: ' + secilen + ' (mods | olcum)\n')
    return 1
  }
  const hedefler = secilen ? [secilen] : Object.keys(HEDEFLER)
  if (argv.includes('--yas')) {
    for (const h of hedefler) yaz(h + ': ' + (durumOku(h).sonYedek ? 'son yedek ' + durumOku(h).sonYedek : 'yedek kaydı yok') + '\n')
    return 0
  }
  let kod = 0
  for (const h of hedefler) {
    const kilit = kilitAl(h)
    if (kilit === null) {
      yaz(h + ': başka süreç yedekliyor\n')
      continue
    }
    // Tetik kararı kilit içinde okunur: kilidi bırakan süreç sonDeneme'yi yazmış olur, ikinci süreç geçmez.
    if (argv.includes('--tetik') && !tetikKarar({ ...durumOku(h), simdi })) {
      kilitBirak(kilit)
      yaz(h + ': gerek yok\n')
      continue
    }
    let r
    try {
      r = hedefYedekle(h, { push: !argv.includes('--yerel'), simdi })
    } finally {
      kilitBirak(kilit)
    }
    yaz(h + ': ' + r.durum + (r.mesaj ? ': ' + r.mesaj : '') + '\n')
    const k = r.durum === 'commit' || r.durum === 'yerel' ? 0 : r.durum === 'yok-uzak' ? 2 : 1
    kod = Math.max(kod, k)
  }
  return kod
}

module.exports = { yedekle, tetikKarar, kos, sirliDosya, HEDEFLER, UZAK_DAL, TETIK_YAS_SN, DENEME_ARALIGI_SN, KILIT_TTL_SN }
if (require.main === module) process.exit(kos(process.argv.slice(2)))
