#!/usr/bin/env node
'use strict'
/**
 * GECE AYAR + GİT YEDEĞİ (ALT-253). Cetvel: docs/standards/makine-tasima-standard.md §3.2.
 *
 * NİÇİN: gece görevi (drive-yedek.cmd) kanban/sage/posta, canlı DB, ~/.secrets ve UnoPIM'i Drive'a alıyordu; ayar
 * parçası (~/.claude ayarları, .claude.json + MCP kayıtları, agent-memory, skill'ler, zamanlı görevler, Recep sözü
 * defteri, Desktop yapılandırması) ve push edilmemiş dallar YALNIZ taşıma günü paketle.cjs ile alınıyordu. Makine
 * teslimden önce bozulsa bunlar kaybolurdu.
 *
 * NE YAPAR: `paketle.cjs --gercek --parcalar <ayar|git>` ile paketi GEÇİCİ klasöre yazar, klasörü tar'layıp
 * "VentHub Yedek" AÇIK anahtarıyla (gpg asimetrik, parola YOK) şifreleyerek hedefe tek dosya koyar, düz paketi siler.
 *   · ayar her gece; git, son git yedeği `--git-gun` günden eskiyse (varsayılan 7) ya da hiç yoksa.
 *   · her türden son `--tut` sürüm (varsayılan 3) kalır.
 * ⛔Düz paket Drive'a YAZILMAZ: `.claude.json` MCP anahtarları taşır (9 Aralık ölçümü), ayar parçası sırdır.
 * Açmak: özel anahtar (~/.gnupg, sır parçasında) + sahibinin parolası:
 *   gpg --decrypt gunluk-ayar-<damga>.tar.gpg | tar -xf - -C <boş klasör>   → tasima-<damga>/ (kur.cjs ile kurulur;
 *   içindeki ayar-<damga>.tar.gpg de aynı açık anahtarla şifrelidir, kur aynı özel anahtarla çözer — ALT-255)
 *
 * KULLANIM:
 *   node scripts/tasima/gunluk-yedek.cjs --hedef <klasör> --anahtar <parmak izi> [--gpg <yol>] [--git-gun 7] [--tut 3]
 *        [--tur ayar|git|hepsi] [--gecici <klasör>]
 * Çıkış: 0 tamam · 1 kırmızı (paketleme/şifreleme/doğrulama) · 2 kullanım hatası.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')

const ONEK = { ayar: 'gunluk-ayar-', git: 'gunluk-git-' }
const UZANTI = '.tar.gpg'

function log(...a) {
  process.stdout.write(a.join(' ') + '\n')
}

function damga(simdi = new Date()) {
  return simdi.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
}

/** Hedefteki bir türün yedekleri, en yeni önce. */
function yedekler(hedef, tur) {
  let adlar = []
  try {
    adlar = fs.readdirSync(hedef)
  } catch {
    return []
  }
  // Sıra ADA göre (damga UTC, sözlük sırası = zaman sırası): mtime'a güvenilmez, gelecek tarihli eski bir dosya yeni
  // yedeği budatabilirdi (bağımsız denetim bulgusu). mtime yalnız git aralığı için taşınır.
  return adlar
    .filter((a) => a.startsWith(ONEK[tur]) && a.endsWith(UZANTI))
    .map((a) => ({ ad: a, mtimeMs: fs.statSync(path.join(hedef, a)).mtimeMs }))
    .sort((x, y) => (x.ad < y.ad ? 1 : x.ad > y.ad ? -1 : 0))
}

/** Önceki kesintiden kalan `<önek>*.tar.gpg.tmp` dosyaları (şifreli ama yarım) budama görmez; açılışta silinir. */
function bayatTmpTemizle(hedef) {
  let adlar = []
  try {
    adlar = fs.readdirSync(hedef)
  } catch {
    return []
  }
  const adaylar = adlar.filter((a) => Object.values(ONEK).some((o) => a.startsWith(o)) && a.endsWith(`${UZANTI}.tmp`))
  const silinen = []
  for (const a of adaylar) {
    // Kilitli (ya da eşzamanlı bir koşunun canlı) .tmp o geceki yedeği düşürmesin: atla.
    try {
      fs.rmSync(path.join(hedef, a), { force: true })
      silinen.push(a)
    } catch {
      /* kilitli: bir sonraki koşu dener */
    }
  }
  return silinen
}

/** Git yedeği gerekiyor mu: hiç yoksa ya da en yenisi `gun` günden eskiyse. */
function gitGerekli(hedef, gun, simdi = Date.now()) {
  const y = yedekler(hedef, 'git')
  if (!y.length) return true
  return simdi - y[0].mtimeMs >= gun * 86400000 - 3600000 // 1 saat pay: 21:00 görevi her hafta aynı saate düşer
}

/** Saklama: türün en yeni `tut` dosyası kalır; silinenlerin adları döner. Yalnız ONEK+UZANTI eşleşen dosyalara dokunur. */
function budama(hedef, tur, tut) {
  const silinen = []
  for (const y of yedekler(hedef, tur).slice(tut)) {
    fs.rmSync(path.join(hedef, y.ad), { force: true })
    silinen.push(y.ad)
  }
  return silinen
}

/**
 * OpenPGP ilk paket etiketi 1 mi (açık anahtarla şifreli oturum anahtarı)? Parola istemeden doğrular
 * (`--list-packets` özel anahtar ister ve pinentry açar; sirlar-yedek.cmd ile aynı yöntem).
 */
function asimetrikGpgMi(dosya) {
  const fd = fs.openSync(dosya, 'r')
  try {
    const b = Buffer.alloc(1)
    if (fs.readSync(fd, b, 0, 1, 0) !== 1) return false
    const x = b[0]
    if ((x & 0x80) === 0) return false
    const etiket = x & 0x40 ? x & 0x3f : (x >> 2) & 0x0f
    return etiket === 1
  } finally {
    fs.closeSync(fd)
  }
}

function gpgBul(verilen) {
  const adaylar = [verilen, process.env.TASIMA_GPG, 'C:\\Program Files\\Git\\usr\\bin\\gpg.exe', 'gpg'].filter(Boolean)
  for (const a of adaylar) {
    const r = spawnSync(a, ['--version'], { encoding: 'utf8', windowsHide: true })
    if (r.status === 0) return a
  }
  return null
}

function tarBul() {
  const sistem = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  return fs.existsSync(sistem) ? sistem : 'tar'
}

/**
 * `tar -cf - -C <ust> <ad>` | gpg --encrypt -r <anahtar>  > <cikis> (çıktı dosyasını Node açar, gpg'nin stdout'una bağlar).
 * ⛔gpg'nin başlattığı keyboxd/gpg-agent miras aldığı tutamaçları açık tutar (ALT-253 ölçümü): bu yüzden gpg'nin
 * stdout'u ve stderr'i borulanmaz, DOSYA tutamacına bağlanır (çıktı → <cikis>, hata → GEÇİCİ dosya) ve bitiş 'exit'
 * olayıyla beklenir ('close' daemon yüzünden gelmeyebilir).
 */
function tarGpg({ ust, ad, cikis, anahtar, gpg, sikistirma, gpgOnArg = [], zamanAsimiMs = 30 * 60000 }) {
  return new Promise((resolve) => {
    const hataDosyasi = path.join(os.tmpdir(), `gunluk-yedek-gpg-${process.pid}-${Date.now()}.txt`)
    // Toplu kip bayrağı YOK (INV-TASIMA-1 kaynak taraması): açık anahtarla şifreleme parola sormaz; --trust-model always
    // güven sorusunu, --no-tty terminal açmayı kapatır. (--yes gerekmez: gpg dosya yazmaz, stdout'a yazar.)
    const gpgArg = [...gpgOnArg, '--no-tty', '--trust-model', 'always', '-r', anahtar]
    if (!sikistirma) gpgArg.push('--compress-algo', 'none')
    // Çıktı YOLU gpg'ye verilmez: Git'in MSYS gpg'si argümandaki kesme işaretini siler ("Drive'ım" → "Driveım",
    // 9 Aralık gerçek bağlam koşusunda ölçüldü; 7 Kasım provasındaki tuzağın aynısı). Dosyayı Node açar, gpg stdout'a yazar.
    gpgArg.push('--encrypt')
    // Tutamaç açma ya da süreç başlatma eşzamanlı fırlatırsa (hedef silinmiş, disk dolu): açılanlar kapatılır,
    // yarım çıktı ve hata dosyası silinir, söz hata koduyla çözülür (PR 2849 denetim gözlemi).
    let hataFd = null
    let cikisFd = null
    let tar
    let g
    try {
      hataFd = fs.openSync(hataDosyasi, 'w')
      cikisFd = fs.openSync(cikis, 'w')
      tar = spawn(tarBul(), ['-cf', '-', '-C', ust, ad], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      g = spawn(gpg, gpgArg, { stdio: ['pipe', cikisFd, hataFd], windowsHide: true })
    } catch (e) {
      if (tar) tar.kill()
      for (const fd of [hataFd, cikisFd]) {
        if (fd === null) continue
        try {
          fs.closeSync(fd)
        } catch {
          /* zaten kapalı */
        }
      }
      if (cikisFd !== null) fs.rmSync(cikis, { force: true })
      fs.rmSync(hataDosyasi, { force: true })
      resolve({ tarKod: -1, gpgKod: -1, tarHata: `başlatılamadı: ${e.code || e.message}`, gpgHata: '' })
      return
    }
    let tarHata = ''
    let boruHata = ''
    tar.stderr.on('data', (d) => (tarHata += d))
    // ⛔ALT-253 bağımsız denetim bulgusu: gpg girdiyi okumadan çıkarsa (süresi dolmuş anahtar, dolu disk) borunun yazma
    // ucu EPIPE fırlatır; dinleyici yoksa süreç çöker, temizlik (finally) hiç koşmaz ve düz paket diskte kalır.
    g.stdin.on('error', (e) => {
      boruHata = e.code || e.message
      tar.kill()
    })
    tar.stdout.on('error', (e) => {
      boruHata = boruHata || e.code || e.message
    })
    tar.stdout.pipe(g.stdin)
    let tarKod = null
    let gpgKod = null
    let bitti = false
    const saat = setTimeout(() => {
      boruHata = boruHata || `zaman aşımı ${Math.round(zamanAsimiMs / 60000)} dk`
      tar.kill()
      g.kill()
      // 'exit' gelmezse de çöz: asılı süreç görevin sonraki adımlarını durdurmamalı.
      if (tarKod === null) tarKod = -1
      if (gpgKod === null) gpgKod = -1
      bitir()
    }, zamanAsimiMs)
    function bitir() {
      if (bitti || tarKod === null || gpgKod === null) return
      bitti = true
      clearTimeout(saat)
      try {
        fs.closeSync(hataFd)
      } catch {
        /* zaten kapalı */
      }
      try {
        fs.closeSync(cikisFd)
      } catch {
        /* zaten kapalı */
      }
      // Çıktı dosyasını Node açtı: başarısızlıkta yarım/boş dosya bırakılmaz (kapatma fırlatsa da silinir).
      if (tarKod !== 0 || gpgKod !== 0) fs.rmSync(cikis, { force: true })
      let gpgHata = ''
      try {
        gpgHata = fs.readFileSync(hataDosyasi, 'utf8')
        fs.rmSync(hataDosyasi, { force: true })
      } catch {
        /* okunamadı */
      }
      resolve({ tarKod, gpgKod, tarHata: `${tarHata.trim()}${boruHata ? ` boru: ${boruHata}` : ''}`.trim(), gpgHata: gpgHata.trim() })
    }
    // Sinyalle biten süreçte kod null gelir: -1 sayılır (null kalsa söz hiç çözülmez, Node sessizce 0 ile çıkardı).
    tar.on('exit', (k) => {
      tarKod = k ?? -1
      bitir()
    })
    g.on('exit', (k) => {
      gpgKod = k ?? -1
      // ⛔ALT-499 (kök sebep, ölçüldü): gpg girdiyi okumadan çıkarsa ve çıkış tar'ın ilk yazısından ÖNCE olursa boru
      // EPIPE'siz kapanır; pipe() hedef kapanınca tar.stdout'u bırakır, kimse okumaz, tar tamponda bloke kalır ve söz
      // zaman aşımına (30 dk) kadar çözülmez. gpg başarısızsa tar'a devam etmenin anlamı yok: sonlandır.
      // gpg 0 ile çıktıysa girdinin tamamını okumuştur; tar bitmek üzeredir, dokunulmaz.
      if (gpgKod !== 0 && tarKod === null) tar.kill()
      bitir()
    })
    tar.on('error', (e) => {
      tarKod = -1
      tarHata += e.message
      g.stdin.end()
      bitir()
    })
    g.on('error', (e) => {
      gpgKod = -1
      tarHata += ` gpg: ${e.message}`
      tar.kill()
      bitir()
    })
  })
}

/**
 * paketle.cjs'i geçici köke koşturur; oluşan tasima-<damga> klasörünü döner.
 * ALT-255'ten beri paketle ayar parçasını da şifreler: --alici ile AÇIK anahtar kullanılır (parola penceresi açılmaz;
 * simetrik yol gece görevini pinentry'de asardı). Böylece geçici klasördeki ayar parçası da düz değildir.
 */
function paketle(gecici, parca, anahtar, gpg) {
  const betik = path.join(__dirname, 'paketle.cjs')
  const r = spawnSync(process.execPath, [betik, '--gercek', '--hedef', gecici, '--parcalar', parca, '--alici', anahtar, ...(gpg ? ['--gpg', gpg] : [])], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  })
  const klasorler = fs.readdirSync(gecici).filter((a) => a.startsWith('tasima-'))
  const tamam = klasorler.find((k) => fs.existsSync(path.join(gecici, k, 'icindekiler.json')))
  return { kod: r.status, cikti: `${r.stdout || ''}${r.stderr || ''}`.trim(), klasor: tamam || null }
}

async function birTur(tur, a, gpg) {
  const gecici = fs.mkdtempSync(path.join(a.gecici || os.tmpdir(), `gunluk-${tur}-`))
  let kod = 1
  try {
    kod = await birTurIc(tur, a, gpg, gecici)
  } finally {
    try {
      fs.rmSync(gecici, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
    } catch (e) {
      // Düz sır yerelde kaldı: görev yeşil görünmemeli (bağımsız denetim gözlemi).
      log(`gunluk-yedek [${tur}]: HATA geçici düz paket silinemedi (${gecici}): ${e.code || e.message}`)
      kod = 1
    }
  }
  return kod
}

async function birTurIc(tur, a, gpg, gecici) {
  {
    const p = paketle(gecici, tur, a.anahtar, gpg)
    const ozet = p.cikti.split('\n').filter((s) => /PAKET TAMAM|KIRMIZI|parça \d|git \S/.test(s))
    for (const s of ozet) log(`  [${tur}] ${s.trim()}`)
    if (!p.klasor || (p.kod !== 0 && p.kod !== 1)) {
      log(`gunluk-yedek [${tur}]: HATA paketleme (kod ${p.kod}) ${p.cikti.split('\n').slice(-3).join(' | ')}`)
      return 1
    }
    const ad = `${ONEK[tur]}${damga()}${UZANTI}`
    const cikis = path.join(a.hedef, ad)
    const geciciCikis = `${cikis}.tmp`
    fs.mkdirSync(a.hedef, { recursive: true })
    const r = await tarGpg({ ust: gecici, ad: p.klasor, cikis: geciciCikis, anahtar: a.anahtar, gpg, sikistirma: tur !== 'git' })
    if (r.tarKod !== 0 || r.gpgKod !== 0) {
      fs.rmSync(geciciCikis, { force: true })
      log(`gunluk-yedek [${tur}]: HATA şifreleme tar=${r.tarKod} gpg=${r.gpgKod} ${r.tarHata} ${r.gpgHata}`.trim())
      return 1
    }
    const bayt = fs.statSync(geciciCikis).size
    if (bayt < 1024 || !asimetrikGpgMi(geciciCikis)) {
      fs.rmSync(geciciCikis, { force: true })
      log(`gunluk-yedek [${tur}]: HATA çıktı doğrulanamadı (${bayt} bayt, açık anahtar paketi değil)`)
      return 1
    }
    fs.renameSync(geciciCikis, cikis)
    const silinen = budama(a.hedef, tur, a.tut)
    log(
      `gunluk-yedek [${tur}]: TAMAM ${ad} ${(bayt / 1048576).toFixed(1)} MB (şifreli, açık anahtar)` +
        (p.kod === 1 ? ' · UYARI: paketlemede okunamayan dosya var (yukarıdaki KIRMIZI satırı)' : '') +
        (silinen.length ? ` · budanan ${silinen.length}: ${silinen.join(', ')}` : ''),
    )
    return p.kod === 1 ? 1 : 0
  }
}

function argAyir(argv) {
  const a = { tut: 3, gitGun: 7, tur: 'hepsi' }
  const degerli = { '--hedef': 'hedef', '--anahtar': 'anahtar', '--gpg': 'gpg', '--git-gun': 'gitGun', '--tut': 'tut', '--tur': 'tur', '--gecici': 'gecici' }
  for (let i = 0; i < argv.length; i++) {
    const k = degerli[argv[i]]
    if (!k) return { hata: `tanımsız bayrak ${argv[i]}` }
    const v = argv[i + 1]
    if (!v || v.startsWith('--')) return { hata: `${argv[i]} bir değer ister` }
    a[k] = ['tut', 'gitGun'].includes(k) ? Number(v) : v
    i++
  }
  if (!a.hedef || !a.anahtar) return { hata: '--hedef ve --anahtar zorunlu' }
  if (!/^[0-9A-F]{40}$/i.test(a.anahtar)) return { hata: '--anahtar 40 haneli parmak izi olmalı (ad ile seçim yok: aynı adda eski anahtar olabilir)' }
  if (!['ayar', 'git', 'hepsi'].includes(a.tur)) return { hata: '--tur ayar|git|hepsi' }
  if (!(a.tut >= 1) || !(a.gitGun >= 1)) return { hata: '--tut ve --git-gun pozitif sayı' }
  // Düz paket geçici köke yazılır: kök hedefin (Drive) içinde ya da hedefle aynıysa düz sır Drive'a düşerdi.
  if (a.gecici) {
    const g = path.resolve(a.gecici).toLowerCase()
    const h = path.resolve(a.hedef).toLowerCase()
    if (g === h || g.startsWith(h + path.sep) || h.startsWith(g + path.sep)) return { hata: '--gecici hedefin içinde ya da üstünde olamaz (düz paket hedefe düşer)' }
  }
  return a
}

async function main(argv) {
  const a = argAyir(argv)
  if (a.hata) {
    process.stderr.write(`gunluk-yedek: ${a.hata}\n`)
    return 2
  }
  const gpg = gpgBul(a.gpg)
  if (!gpg) {
    log('gunluk-yedek: HATA gpg bulunamadı')
    return 1
  }
  const ls = spawnSync(gpg, ['--no-tty', '--list-keys', a.anahtar], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  if (ls.status !== 0) {
    log(`gunluk-yedek: HATA açık anahtar anahtarlıkta yok (${a.anahtar.slice(0, 8)}…) ${(ls.stderr || '').trim()}`)
    return 1
  }
  const bayat = bayatTmpTemizle(a.hedef)
  if (bayat.length) log(`gunluk-yedek: önceki kesintiden kalan ${bayat.length} yarım dosya silindi: ${bayat.join(', ')}`)
  let kod = 0
  if (a.tur !== 'git') kod = Math.max(kod, await birTur('ayar', a, gpg))
  if (a.tur === 'git' || (a.tur === 'hepsi' && gitGerekli(a.hedef, a.gitGun))) kod = Math.max(kod, await birTur('git', a, gpg))
  else if (a.tur === 'hepsi') {
    const y = yedekler(a.hedef, 'git')[0]
    log(`gunluk-yedek [git]: atlandı, son git yedeği ${y ? y.ad : '-'} (${a.gitGun} günde bir)`)
  }
  return kod
}

module.exports = { yedekler, gitGerekli, budama, bayatTmpTemizle, asimetrikGpgMi, argAyir, damga, tarGpg }

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (k) => {
      process.exitCode = k
    },
    (e) => {
      log(`gunluk-yedek: HATA ${e && e.stack ? e.stack : e}`)
      process.exitCode = 1
    },
  )
}
