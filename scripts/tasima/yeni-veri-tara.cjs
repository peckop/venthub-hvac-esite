#!/usr/bin/env node
'use strict'
/**
 * YENİ VERİ YERİ TARAYICI (ALT-253). Cetvel: docs/standards/makine-tasima-standard.md §3.2.
 *
 * NİÇİN: envanter (`envanter.cjs`) sabit bir listedir. Listedeki klasörlerin altına eklenen dosyalar yedeğe
 * kendiliğinden girer, ama listede olmayan YENİ bir veri yerine (yeni araç klasörü, yeni bir .db) kimse bakmaz;
 * makine bozulunca o veri sessizce kaybolur. Bu betik bilinen kökleri tarar ve envanterde de, bilerek dışarıda
 * bırakılanlar listesinde (`DISARIDA`) de olmayan her girdiyi YENİ diye yazar.
 *
 * Taranan: ev kökünün, ~/.claude'un, ~/.wrongstack'in ve %APPDATA%/Claude'un birinci düzey girdileri; ayrıca bu
 * köklerin altında 3 düzeye kadar her SQLite dosyası (.db/.sqlite/.sqlite3; node_modules ve .git hariç).
 * Salt okur, hiçbir şey yazmaz (yalnız --cikti verilirse o dosyaya).
 *
 * TABAN: bugün envanter dışında yüzlerce eski kişisel klasör var (9 Aralık: ev kökünde 171 klasör). Gece görevi
 * `--taban <dosya>` ile koşar: dosya yoksa bugünkü liste taban olarak yazılır, sonra yalnız TABANDAN SONRA çıkan
 * girdi uyarı verir. Tabandaki eski girdilerin sınıflanması ayrı iştir (kitap §3.2).
 *
 * KULLANIM: node scripts/tasima/yeni-veri-tara.cjs [--ev <yol>] [--appdata <yol>] [--taban <dosya> [--taban-yenile]] [--json] [--cikti <dosya>]
 * Çıkış: 0 = yeni yok · 1 = YENİ var (uyarı; gece görevi bunu kırmızı saymaz, satır yazar) · 2 = kullanım hatası.
 */
const fs = require('node:fs')
const path = require('node:path')

const E = require('./envanter.cjs')

const DB_DESEN = /\.(sqlite3?|db)$/i
const DB_YAN = /\.(sqlite3?|db)-(wal|shm|journal)$/i
const ATLA_DIZIN = /^(node_modules|\.git|__pycache__)$/

const posix = (p) => p.split(path.sep).join('/')

/** Envanterin kapsadığı yolları (kök etiketiyle, `ev/.claude/skills` gibi) çıkarır; glob öğesi üst klasörünü değil kendi desenini kapsar. */
function kapsananlar(kokler) {
  const yollar = []
  for (const o of E.ogeleriAc(kokler)) {
    if (!o.yol) continue
    yollar.push({ etiket: o.kok, yol: o.yol, glob: o.tur === 'glob' })
  }
  for (const g of E.GIT_DEPOLARI) yollar.push({ etiket: g.kok, yol: g.yol, glob: false, git: true })
  for (const d of E.DISARIDA) yollar.push({ etiket: d.kok, yol: d.yol, glob: d.yol.includes('*'), disarida: true })
  return yollar
}

function desenRe(yol) {
  return new RegExp(`^${yol.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`, 'i')
}

/**
 * Bir mantıksal yol (`ev/.claude/foo`) envanter ya da DISARIDA tarafından kapsanıyor mu?
 * Kapsanır: tam eşleşme, kapsanan bir yolun altında olmak, ya da kapsanan bir yolun ATASI olmak (atası taranmış sayılır
 * çünkü alt yolu bilinçli olarak listelenmiştir: ~/.claude gibi kökler kendi birinci düzeyiyle ayrıca taranır).
 */
function kapsaniyorMu(etiket, goreli, liste, { ataSayilir = false } = {}) {
  const g = goreli.toLowerCase()
  for (const k of liste) {
    if (k.etiket !== etiket) continue
    const y = k.yol.toLowerCase()
    if (k.glob) {
      if (desenRe(y).test(g)) return true
      continue
    }
    if (y === '' && k.git) {
      // ana depo (depo kökü) yalnız depo etiketinde; ev altında karşılığı yok.
      continue
    }
    if (g === y || g.startsWith(y + '/')) return true
    if (ataSayilir && y.startsWith(g + '/')) return true
  }
  return false
}

function birinciDuzey(dizin) {
  try {
    return fs.readdirSync(dizin, { withFileTypes: true })
  } catch {
    return []
  }
}

/** Kökler altında en çok `derinlik` düzeye kadar SQLite dosyalarını bulur. */
function dbBul(kokDizin, derinlik) {
  const sonuc = []
  const yigin = [{ d: kokDizin, n: 0 }]
  while (yigin.length) {
    const { d, n } = yigin.pop()
    for (const g of birinciDuzey(d)) {
      const k = path.join(d, g.name)
      if (g.isSymbolicLink()) continue
      if (g.isDirectory()) {
        if (n + 1 < derinlik && !ATLA_DIZIN.test(g.name)) yigin.push({ d: k, n: n + 1 })
      } else if (g.isFile() && DB_DESEN.test(g.name) && !DB_YAN.test(g.name)) sonuc.push(k)
    }
  }
  return sonuc
}

/**
 * @returns {{yeni: {etiket:string, yol:string, tur:'dizin'|'dosya'|'db'}[], taranan: number}}
 */
function tara(kokler) {
  const liste = kapsananlar(kokler)
  const yeni = []
  let taranan = 0
  const ekle = (etiket, goreli, tur) => {
    if (!yeni.some((x) => x.etiket === etiket && x.yol === goreli)) yeni.push({ etiket, yol: goreli, tur })
  }
  // Birinci düzey taramalar: [etiket, kök içindeki göreli taban]
  const tabanlar = [
    ['ev', ''],
    ['ev', '.claude'],
    ['ev', '.wrongstack'],
    ['ev', '.wrongstack/projects'],
    ['appdata', 'Claude'],
  ]
  for (const [etiket, taban] of tabanlar) {
    const dizin = path.join(kokler[etiket], ...taban.split('/').filter(Boolean))
    for (const g of birinciDuzey(dizin)) {
      if (g.isSymbolicLink()) continue
      const goreli = taban ? `${taban}/${g.name}` : g.name
      // Birinci düzeyde yalnız klasörler: gevşek dosyalar (betik, NTUSER.*, *.journal.tmp-*, -wal) her gece değişir ve gürültüdür;
      // veri yeri klasördür ya da .db'dir (veritabanları aşağıda ayrıca taranır).
      if (!g.isDirectory()) continue
      taranan++
      if (!kapsaniyorMu(etiket, goreli, liste, { ataSayilir: true })) ekle(etiket, goreli, g.isDirectory() ? 'dizin' : 'dosya')
    }
  }
  // SQLite dosyaları: aynı kökler, 3 düzey
  for (const [etiket, taban] of [
    ['ev', '.claude'],
    ['ev', '.wrongstack'],
    ['appdata', 'Claude'],
  ]) {
    const dizin = path.join(kokler[etiket], ...taban.split('/'))
    for (const k of dbBul(dizin, 3)) {
      const goreli = posix(path.relative(kokler[etiket], k))
      taranan++
      if (!kapsaniyorMu(etiket, goreli, liste)) ekle(etiket, goreli, 'db')
    }
  }
  yeni.sort((a, b) => (`${a.etiket}/${a.yol}` < `${b.etiket}/${b.yol}` ? -1 : 1))
  return { yeni, taranan }
}

const anahtar = (y) => `${y.etiket}/${y.yol}`.toLowerCase()

/**
 * Taban karşılaştırması: taban dosyası yoksa bugünkü envanter dışı liste taban olarak yazılır (ilk koşu, uyarı yok);
 * varsa yalnız tabanda OLMAYANLAR yeni sayılır. Taban yalnız --taban-yenile ile bilerek yeniden yazılır.
 * @returns {{yeni: object[], tabanda: number, tabanYazildi: boolean}}
 */
function tabanlaKarsilastir(r, tabanYolu, { yenile = false, simdi = new Date() } = {}) {
  let taban = null
  let okundu = false
  if (!yenile) {
    try {
      taban = JSON.parse(fs.readFileSync(tabanYolu, 'utf8'))
      okundu = true
    } catch (e) {
      if (e.code !== 'ENOENT') throw new Error(`taban okunamadı (${tabanYolu}): ${e.message}`)
    }
  }
  if (okundu && (taban === null || typeof taban !== 'object' || !Array.isArray(taban.girdiler))) {
    throw new Error(`taban biçimi geçersiz (${tabanYolu}): girdiler dizisi yok`)
  }
  if (!taban) {
    fs.mkdirSync(path.dirname(tabanYolu), { recursive: true })
    const gecici = tabanYolu + '.tmp'
    fs.writeFileSync(gecici, JSON.stringify({ surum: 1, yazildi: simdi.toISOString(), girdiler: r.yeni.map(anahtar) }, null, 2))
    fs.renameSync(gecici, tabanYolu)
    return { yeni: [], tabanda: r.yeni.length, tabanYazildi: true }
  }
  const bilinen = new Set(taban.girdiler || [])
  return { yeni: r.yeni.filter((y) => !bilinen.has(anahtar(y))), tabanda: bilinen.size, tabanYazildi: false }
}

function main(argv) {
  const a = { deger: {}, bayrak: new Set() }
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i]
    if (x === '--json') a.bayrak.add('json')
    else if (x === '--taban-yenile') a.bayrak.add('taban-yenile')
    else if (['--ev', '--appdata', '--cikti', '--taban'].includes(x)) {
      const v = argv[i + 1]
      if (!v || v.startsWith('--')) {
        process.stderr.write(`yeni-veri-tara: ${x} bir değer ister\n`)
        return 2
      }
      a.deger[x.slice(2)] = v
      i++
    } else {
      process.stderr.write(`yeni-veri-tara: tanımsız bayrak ${x}\n`)
      return 2
    }
  }
  const kokler = E.kokleriCoz({ ev: a.deger.ev, appdata: a.deger.appdata })
  const r = tara(kokler)
  let ek = ''
  if (a.deger.taban) {
    let k
    try {
      k = tabanlaKarsilastir(r, a.deger.taban, { yenile: a.bayrak.has('taban-yenile') })
    } catch (e) {
      process.stderr.write(`yeni-veri-tara: ${e.message}\n`)
      return 2
    }
    r.yeni = k.yeni
    ek = k.tabanYazildi
      ? ` · taban YAZILDI: ${k.tabanda} envanter dışı girdi bilinen sayıldı (${a.deger.taban})`
      : ` · tabanda ${k.tabanda} bilinen girdi`
  }
  const metin = a.bayrak.has('json')
    ? JSON.stringify(r, null, 2)
    : r.yeni.length
      ? r.yeni.map((y) => `YENI VERI YERI (envanterde yok): ${y.etiket}/${y.yol} [${y.tur}]`).join('\n') +
        `\nyeni-veri-tara: ${r.yeni.length} yeni / ${r.taranan} taranan${ek} — envanter.cjs ENVANTER'e ya da DISARIDA'ya (sebebiyle) eklenmeli`
      : `yeni-veri-tara: yeni veri yeri yok (${r.taranan} taranan${ek})`
  // Taban YAZILDIYSA da uyarıdır (çıkış 1): taban silinir ya da boşalırsa sessizce yeniden yazılıp bekleyen yeni girdileri
  // yutardı; çıkış 0 gece görevinde uyarı dosyasını da siliyordu (bağımsız denetim bulgusu).
  const tabanYazildi = ek.includes('taban YAZILDI')
  const sonMetin = tabanYazildi ? `UYARI: veri tabanı yeniden yazıldı; ilk kurulum değilse taban dosyası kaybolmuş demektir.\n${metin}` : metin
  if (a.deger.cikti) fs.writeFileSync(a.deger.cikti, sonMetin + '\n')
  process.stdout.write(sonMetin + '\n')
  return r.yeni.length || tabanYazildi ? 1 : 0
}

module.exports = { tara, kapsaniyorMu, kapsananlar, dbBul, tabanlaKarsilastir }

if (require.main === module) process.exitCode = main(process.argv.slice(2))
