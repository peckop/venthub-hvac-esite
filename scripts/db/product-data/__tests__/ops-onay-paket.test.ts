/**
 * KTL-306 D1a-2 (B7): genel veri paketi yazıcısında onay numarasının PAKETTEN okunması ve sabotaj testleri S1-S23
 * (tasarım: docs/plans/ktl306-b7-onay-kapisi-tasarimi-2026-12-24.md §3 ve §5). Ağa ve canlıya çıkmaz.
 *
 * Yöntem: `_ops-onay.mjs`, `_git-oku.mjs`, `_paket-arguman.mjs` ve `veri-paketi-kurallar.mjs` GEÇİCİ gerçek bir git deposuna kopyalanır;
 * kopyadaki `_git-oku.mjs` içindeki sabit GitHub adresi yerel bir çıplak depoya çevrilir (üretim imzasında enjeksiyon parametresi YOKTUR:
 * değiştirilen yalnız bu test kopyasıdır). Kapının işlevleri bir çocuk süreçte (gerçek git, gerçek dosya sistemi) çağrılır; böylece GIT_* ortamı,
 * PATH ve uzak adres sabotajları gerçekten uygulanır. Yazım yapılmaz, canlıya dokunulmaz.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { argumanlar, paketAdi } from '../_paket-arguman.mjs'

const KOK = join(__dirname, '..')
const DESTEK = ['_ops-onay.mjs', '_git-oku.mjs', '_paket-arguman.mjs', 'veri-paketi-kurallar.mjs', 'veri-paketi-sss.mjs']
const GITHUB = 'https://github.com/peckop/venthub-hvac-esite.git'
const GIT_PAKET = 'scripts/db/product-data/paketler'
const AD = 'ornek-paket'
const BASLIK_PAKET = "/**\n * OPS-ONAY-NO: paket\n */\nimport './_ops-onay.mjs'\nconsole.log('GECTI')\n"
const BASLIK_SAYI = "/**\n * OPS-ONAY-NO: 777\n */\nimport './_ops-onay.mjs'\nconsole.log('GECTI')\n"

type Islev = 'paketOnayNo' | 'girisKarari' | 'masterdanOku'
type Ortam = Record<string, string | undefined>
interface Karar { red: string | null; isNo: string | null }

const lfOzet = (m: string) => createHash('sha256').update(m.replace(/\r\n/g, '\n')).digest('hex')
const paketMetni = (alanlar: Record<string, unknown> = {}) => JSON.stringify({ paket: AD, onay_no: '777', kiraci: 'x', satirlar: [], ...alanlar }, null, 1) + '\n'
const ozetMetni = (kayit: Record<string, string>) => JSON.stringify(kayit, null, 1) + '\n'
const duz = (y: string) => y.replace(/\\/g, '/')

interface Secenek {
  paket?: string
  ozetler?: string | null
  baslik?: string
  uzakAdres?: 'yok'
  refKur?: boolean
}

const temizlenecek: string[] = []
afterAll(() => {
  for (const d of temizlenecek) rmSync(d, { recursive: true, force: true })
})

/** Git komutu: yerel/küresel yapılandırmadan yalıtılmış, sabit kimlikli. */
function gitKos(cwd: string, bos: string, ...args: string[]): string {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (typeof v === 'string' && !/^git_/i.test(k)) env[k] = v
  Object.assign(env, { GIT_CONFIG_GLOBAL: bos, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' })
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function kur(s: Secenek = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'vp-onay-'))
  temizlenecek.push(tmp)
  const bos = join(tmp, 'bos-gitconfig')
  writeFileSync(bos, '')
  const repo = join(tmp, 'repo')
  const uzak = join(tmp, 'uzak.git')
  const dizin = join(repo, 'scripts', 'db', 'product-data')
  mkdirSync(join(dizin, 'paketler'), { recursive: true })
  mkdirSync(uzak)
  const uzakAdres = s.uzakAdres === 'yok' ? join(tmp, 'yok.git') : uzak
  for (const d of DESTEK) copyFileSync(join(KOK, d), join(dizin, d))
  const kaynak = readFileSync(join(dizin, '_git-oku.mjs'), 'utf8')
  if (!kaynak.includes(GITHUB)) throw new Error('_git-oku.mjs içinde sabit GitHub adresi bulunamadı (test kopyası kurulamaz)')
  writeFileSync(join(dizin, '_git-oku.mjs'), kaynak.replace(GITHUB, duz(uzakAdres)))
  writeFileSync(join(dizin, 'veri-paketi-yaz.mjs'), s.baslik ?? BASLIK_PAKET)
  const paket = s.paket ?? paketMetni()
  writeFileSync(join(dizin, 'paketler', `${AD}.json`), paket)
  if (s.ozetler !== null) writeFileSync(join(dizin, 'paketler', 'onayli-ozetler.json'), s.ozetler ?? ozetMetni({ 777: lfOzet(paket) }))
  writeFileSync(
    join(dizin, 'surucu.mjs'),
    [
      "import { pathToFileURL, fileURLToPath } from 'node:url'",
      "import { dirname, join } from 'node:path'",
      'const dizin = dirname(fileURLToPath(import.meta.url))',
      'const { islev, args } = JSON.parse(process.argv[2])',
      "const onay = await import(pathToFileURL(join(dizin, '_ops-onay.mjs')).href)",
      "const git = await import(pathToFileURL(join(dizin, '_git-oku.mjs')).href)",
      "const sonuc = islev === 'paketOnayNo' ? onay.paketOnayNo(...args) : islev === 'girisKarari' ? onay.girisKarari(...args) : git.masterdanOku(...args)",
      'console.log(JSON.stringify(sonuc ?? null))',
      '',
    ].join('\n'),
  )
  gitKos(repo, bos, 'init', '-q', '-b', 'master')
  gitKos(repo, bos, 'add', '-A')
  gitKos(repo, bos, 'commit', '-q', '-m', 'ilk')
  gitKos(uzak, bos, 'init', '-q', '--bare')
  gitKos(repo, bos, 'push', '-q', uzak, 'HEAD:refs/heads/master')
  if (s.refKur !== false) gitKos(repo, bos, 'update-ref', 'refs/remotes/origin/master', 'HEAD')
  const git = (...a: string[]) => gitKos(repo, bos, ...a)
  const sonuc = (islev: Islev, args: unknown[], env: Ortam = {}, dir = dizin): unknown => {
    const r = spawnSync(process.execPath, [join(dir, 'surucu.mjs'), JSON.stringify({ islev, args })], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000 })
    if (r.status !== 0) throw new Error(`sürücü çıkış ${r.status}: ${r.stderr}`)
    return JSON.parse(r.stdout.trim())
  }
  const karar = (betik: string, argv: string[]): Karar => sonuc('girisKarari', [betik, argv]) as Karar
  const onayNo = (env?: Ortam) => sonuc('paketOnayNo', [AD], env)
  const master = (yol = `${GIT_PAKET}/${AD}.json`, env?: Ortam) => sonuc('masterdanOku', [yol], env)
  return { tmp, bos, repo, uzak, dizin, git, sonuc, karar, onayNo, master, yazici: join(dizin, 'veri-paketi-yaz.mjs') }
}

const ZAMAN = { timeout: 90_000 }

describe('paketOnayNo: numara paketten, master çiftiyle doğrulanarak (OPS şartı 1)', () => {
  it('olumlu kontrol: paket, özet kaydı ve disk üçü birlikte tutuyorsa onay_no döner', ZAMAN, () => {
    const f = kur()
    expect(f.onayNo()).toBe('777')
    expect(f.master()).toBe(paketMetni())
  })

  it('S21 worktree (.git bir dosya): yazılı yol yeşil yolu çalışır', ZAMAN, () => {
    const f = kur()
    const wt = join(f.tmp, 'wt')
    f.git('worktree', 'add', '-q', '--detach', wt, 'HEAD')
    expect(f.sonuc('paketOnayNo', [AD], undefined, join(wt, 'scripts', 'db', 'product-data'))).toBe('777')
  })

  const bozukPaketler: Array<[string, string, string]> = [
    ['onay_no yok', paketMetni({ onay_no: undefined }), '777'],
    ['başı sıfırlı "007"', paketMetni({ onay_no: '007' }), '007'],
    ['sayı tipi 777', paketMetni({ onay_no: 777 }), '777'],
    ['boşluklu " 777"', paketMetni({ onay_no: ' 777' }), ' 777'],
    ['beş haneli', paketMetni({ onay_no: '12345' }), '12345'],
    ['dosya adıyla uyuşmayan paket alanı', paketMetni({ paket: 'baska-paket' }), '777'],
  ]
  it.each(bozukPaketler)('S2/S18 %s: yazılı yol kapalı (null)', ZAMAN, (_ad: string, paket: string, kayitNo: string) => {
    // özet kaydı, paketin kendi özetiyle HER İKİ olası anahtarda da kayıtlı: kapanış yalnız numara/biçim denetiminden gelir
    const f = kur({ paket, ozetler: ozetMetni({ [kayitNo]: lfOzet(paket), 777: lfOzet(paket) }) })
    expect(f.onayNo()).toBeNull()
  })

  it('S3 onayli-ozetler.json içinde bu numara için kayıt yok → null', ZAMAN, () => {
    expect(kur({ ozetler: ozetMetni({ 111: 'a'.repeat(64) }) }).onayNo()).toBeNull()
  })

  it("S19 paket master'da var ama onayli-ozetler.json master'da yok → null", ZAMAN, () => {
    expect(kur({ ozetler: null }).onayNo()).toBeNull()
  })

  it('S4 kayıtlı özet diskteki paketin özeti değil → null', ZAMAN, () => {
    expect(kur({ ozetler: ozetMetni({ 777: 'b'.repeat(64) }) }).onayNo()).toBeNull()
  })

  it('S11 paket ve özet kaydı çalışma ağacında BİRLİKTE değiştirilmiş (master farklı) → null', ZAMAN, () => {
    const f = kur()
    const yeni = paketMetni({ onay_no: '778' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), yeni)
    writeFileSync(join(f.dizin, 'paketler', 'onayli-ozetler.json'), ozetMetni({ 778: lfOzet(yeni) }))
    expect(f.onayNo()).toBeNull()
  })

  it("S14 diskteki paket master'daki paketten farklı, master'daki özet kaydı diskle eşleşiyor → null", ZAMAN, () => {
    const disk = paketMetni({ satirlar: [{ tablo: 'katalog_model' }] })
    const f = kur({ paket: paketMetni(), ozetler: ozetMetni({ 777: lfOzet(disk) }) })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), disk)
    expect(f.onayNo()).toBeNull()
  })

  it("CRLF farkı özeti değiştirmez (LF'ye çevrilerek karşılaştırılır)", ZAMAN, () => {
    const f = kur()
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), paketMetni().replace(/\n/g, '\r\n'))
    expect(f.onayNo()).toBe('777')
  })
})

describe('git okuması KAPALI düşer (S6, S12, S15, S16, S20, S22)', () => {
  it("S12 origin/master ref'i yok → null", ZAMAN, () => {
    expect(kur({ refKur: false }).onayNo()).toBeNull()
  })

  it.skipIf(process.platform === 'win32')("S12 PATH başına sahte bir `git` konmuş: sabit mutlak yoldaki git kullanılır, sahte çalıştırılmaz", ZAMAN, () => {
    const f = kur()
    const sahteDizin = join(f.tmp, 'sahte-yol')
    mkdirSync(sahteDizin)
    const iz = join(f.tmp, 'sahte-git-calisti')
    writeFileSync(join(sahteDizin, 'git'), `#!/bin/sh\necho calisti > ${iz}\necho ${'0'.repeat(40)}\n`, { mode: 0o755 })
    expect(f.onayNo({ PATH: `${sahteDizin}:${process.env.PATH ?? ''}` })).toBe('777')
    expect(existsSync(iz)).toBe(false)
  })

  it("S24 `git replace` ile master commit'i ve blob'u yerine konmuş: yerine koyma görülmez, gerçek içerik okunur", ZAMAN, () => {
    const f = kur()
    const iyiCommit = f.git('rev-parse', 'HEAD')
    const iyiBlob = f.git('rev-parse', `HEAD:scripts/db/product-data/paketler/${AD}.json`)
    const kotuPaket = paketMetni({ onay_no: '999' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), kotuPaket)
    const kotuBlob = f.git('hash-object', '-w', `scripts/db/product-data/paketler/${AD}.json`)
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    const kotuCommit = f.git('rev-parse', 'HEAD')
    f.git('replace', iyiCommit, kotuCommit)
    f.git('replace', iyiBlob, kotuBlob)
    f.git('update-ref', 'refs/remotes/origin/master', iyiCommit)
    expect(f.master()).toBe(paketMetni())
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), paketMetni()) // disk iyi hâle döner (replace ref'i git komutlarını da etkiler, reset kullanılmaz)
    expect(f.onayNo()).toBe('777')
  })

  it("S12 dosya master'da yok → null", ZAMAN, () => {
    expect(kur().master(`${GIT_PAKET}/olmayan-paket.json`)).toBeNull()
  })

  it('S6 yol kaçırma ve biçim dışı yol reddedilir (git hiç çağrılmadan)', ZAMAN, () => {
    const f = kur()
    for (const y of ['../x.json', `${GIT_PAKET}/../../../../etc/passwd`, `${GIT_PAKET}/a b.json`, `${GIT_PAKET}/-x.json`, 'scripts/db/product-data/_ops-onay.mjs', `${GIT_PAKET}/${AD}.json:x`]) {
      expect(f.master(y)).toBeNull()
    }
    expect(f.sonuc('paketOnayNo', ['../x'])).toBeNull()
    expect(f.sonuc('paketOnayNo', ['a b'])).toBeNull()
  })

  it("S15 origin/master adlı yerel ETİKET dal-izleme ref'inden önce çözülmez (tam ad kullanılır)", ZAMAN, () => {
    const f = kur()
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), paketMetni({ onay_no: '999' }))
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    f.git('tag', 'origin/master', 'HEAD')
    f.git('reset', '-q', '--hard', 'HEAD~1')
    expect(f.master()).toBe(paketMetni())
  })

  it('S16 GIT_DIR sahte depoya çevrilmiş: temizlenmiş ortamla yine gerçek depo okunur', ZAMAN, () => {
    const f = kur()
    const sahte = join(f.tmp, 'sahte')
    mkdirSync(sahte)
    gitKos(sahte, f.bos, 'init', '-q', '-b', 'master')
    expect(f.master(undefined, { GIT_DIR: join(sahte, '.git'), GIT_WORK_TREE: sahte, GIT_ALTERNATE_OBJECT_DIRECTORIES: sahte })).toBe(paketMetni())
  })

  it("S20 yerel ref update-ref ile oynatılmış (GitHub'daki master farklı) → null", ZAMAN, () => {
    const f = kur()
    const kotu = paketMetni({ onay_no: '999' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), kotu)
    writeFileSync(join(f.dizin, 'paketler', 'onayli-ozetler.json'), ozetMetni({ 999: lfOzet(kotu) }))
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    f.git('update-ref', 'refs/remotes/origin/master', 'HEAD')
    expect(f.onayNo()).toBeNull()
    expect(f.master()).toBeNull()
  })

  it("S20b uzakta 'a/refs/heads/master' adlı sahte dal (ls-remote deseni sondan eşler) ve yerel ref ona oynatılmış → null", ZAMAN, () => {
    const f = kur()
    const kotu = paketMetni({ onay_no: '999' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), kotu)
    writeFileSync(join(f.dizin, 'paketler', 'onayli-ozetler.json'), ozetMetni({ 999: lfOzet(kotu) }))
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    f.git('push', '-q', f.uzak, 'HEAD:refs/heads/a/refs/heads/master')
    f.git('update-ref', 'refs/remotes/origin/master', 'HEAD')
    expect(f.onayNo()).toBeNull()
    expect(f.master()).toBeNull()
  })

  it('S20 ağ yok / uzak adres ulaşılamıyor → null', ZAMAN, () => {
    expect(kur({ uzakAdres: 'yok' }).onayNo()).toBeNull()
  })

  it('S22 origin adresi çevrilmiş, url.insteadOf ve GIT_CONFIG_* ile yeniden yazma denemesi: doğrulama sahte depoya GİTMEZ → null', ZAMAN, () => {
    const f = kur()
    const kotu = paketMetni({ onay_no: '999' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), kotu)
    writeFileSync(join(f.dizin, 'paketler', 'onayli-ozetler.json'), ozetMetni({ 999: lfOzet(kotu) }))
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    f.git('update-ref', 'refs/remotes/origin/master', 'HEAD')
    const sahteUzak = join(f.tmp, 'sahte-uzak.git')
    mkdirSync(sahteUzak)
    gitKos(sahteUzak, f.bos, 'init', '-q', '--bare')
    f.git('push', '-q', sahteUzak, 'HEAD:refs/heads/master')
    f.git('remote', 'add', 'origin', sahteUzak)
    f.git('config', `url.${duz(sahteUzak)}.insteadOf`, duz(f.uzak))
    const env = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${duz(sahteUzak)}.insteadOf`, GIT_CONFIG_VALUE_0: duz(f.uzak), HTTPS_PROXY: 'http://127.0.0.1:9', HTTP_PROXY: 'http://127.0.0.1:9' }
    expect(f.onayNo(env)).toBeNull()
  })

  it('S22 TEMP/TMPDIR bir deponun İÇİNE çevrilmiş (o depoda url.insteadOf var): nötr dizin depo sayılmaz, doğrulama sahte depoya GİTMEZ → null', ZAMAN, () => {
    const f = kur()
    const kotu = paketMetni({ onay_no: '999' })
    writeFileSync(join(f.dizin, 'paketler', `${AD}.json`), kotu)
    writeFileSync(join(f.dizin, 'paketler', 'onayli-ozetler.json'), ozetMetni({ 999: lfOzet(kotu) }))
    f.git('add', '-A')
    f.git('commit', '-q', '-m', 'kotu')
    f.git('update-ref', 'refs/remotes/origin/master', 'HEAD')
    const sahteUzak = join(f.tmp, 'sahte-uzak.git')
    mkdirSync(sahteUzak)
    gitKos(sahteUzak, f.bos, 'init', '-q', '--bare')
    f.git('push', '-q', sahteUzak, 'HEAD:refs/heads/master')
    f.git('config', `url.${duz(sahteUzak)}.insteadOf`, duz(f.uzak))
    const depoIci = join(f.repo, 'gecici-icerde')
    mkdirSync(depoIci)
    expect(f.onayNo({ TEMP: depoIci, TMP: depoIci, TMPDIR: depoIci })).toBeNull()
  })
})

describe('modül düzeyi kapı (girisKarari): işaret yalnız genel yazıcıda geçerli, numara paketten', () => {
  const YAZIM = ['--apply', '--paket', AD, '--cikti', 'x']

  it('olumlu kontrol: genel yazıcı + işaret + yazım bayrağı → numara pakettendir', ZAMAN, () => {
    const f = kur()
    expect(f.karar(f.yazici, YAZIM)).toEqual({ red: null, isNo: '777' })
    expect(f.karar(f.yazici, ['--rollback', 'y.json', '--paket', AD, '--cikti', 'x'])).toEqual({ red: null, isNo: '777' })
  })

  it('kuru koşum: numara aranmaz (git çağrılmaz), red yok', ZAMAN, () => {
    const f = kur()
    expect(f.karar(f.yazici, ['--paket', AD, '--cikti', 'x'])).toEqual({ red: null, isNo: null })
  })

  it('S5 --paket yok → yazılı yol kapalı', ZAMAN, () => {
    const f = kur()
    expect(f.karar(f.yazici, ['--apply', '--cikti', 'x'])).toEqual({ red: null, isNo: null })
  })

  it('S23 yinelenen --paket → yazılı yol kapalı (kapı ile yazıcı farklı paket görmez)', ZAMAN, () => {
    const f = kur()
    expect(f.karar(f.yazici, ['--apply', '--paket', AD, '--paket', 'baska-paket', '--cikti', 'x'])).toEqual({ red: null, isNo: null })
    expect(f.karar(f.yazici, ['--apply', `--paket=${AD}`, '--cikti', 'x'])).toEqual({ red: null, isNo: null })
  })

  it('S1/S10 başlıkta işaret yerine sayı: genel yazıcıda yazılı yol kapalı (sayı biçimi kabul edilmez)', ZAMAN, () => {
    const f = kur({ baslik: BASLIK_SAYI })
    expect(f.karar(f.yazici, YAZIM)).toEqual({ red: null, isNo: null })
  })

  it('S1 başlıkta hem işaret hem sayı satırı: belirsiz, yazılı yol kapalı', ZAMAN, () => {
    const f = kur({ baslik: '/**\n * OPS-ONAY-NO: paket\n * OPS-ONAY-NO: 777\n */\n' })
    expect(f.karar(f.yazici, YAZIM)).toEqual({ red: null, isNo: null })
  })

  it('S13 işareti başka bir betik taşıyor → modül düzeyi RET (kuru koşumda da)', ZAMAN, () => {
    const f = kur()
    const diger = join(f.tmp, 'diger.mjs')
    writeFileSync(diger, `/**\n * OPS-ONAY-NO: paket\n */\nimport ${JSON.stringify(pathToFileURL(join(f.dizin, '_ops-onay.mjs')).href)}\nconsole.log('GECTI')\n`)
    const r = spawnSync(process.execPath, [diger], { encoding: 'utf8', timeout: 60000 })
    expect(r.status).toBe(1)
    expect(r.stdout).not.toContain('GECTI')
    expect(r.stderr).toMatch(/yalnız scripts\/db\/product-data\/veri-paketi-yaz\.mjs/)
    const k = f.karar(diger, ['--apply'])
    expect(k.red).toMatch(/yalnız/)
    expect(k.isNo).toBeNull()
  })

  it('S13 olumlu kontrol: aynı modül gerçek genel yazıcıdan (işaretli) kuru koşumda geçer', ZAMAN, () => {
    const f = kur()
    const r = spawnSync(process.execPath, [f.yazici], { encoding: 'utf8', timeout: 60000 })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('GECTI')
  })

  it('S17 aynı adlı betik başka dizinde (kopya) işaretle çalıştırılır → RET', ZAMAN, () => {
    const f = kur()
    const baska = join(f.tmp, 'baska-dizin')
    mkdirSync(baska)
    const kopya = join(baska, 'veri-paketi-yaz.mjs')
    writeFileSync(kopya, `/**\n * OPS-ONAY-NO: paket\n */\nimport ${JSON.stringify(pathToFileURL(join(f.dizin, '_ops-onay.mjs')).href)}\nconsole.log('GECTI')\n`)
    const r = spawnSync(process.execPath, [kopya], { encoding: 'utf8', timeout: 60000 })
    expect(r.status).toBe(1)
    expect(r.stdout).not.toContain('GECTI')
  })

  it.skipIf(process.platform === 'win32')('S17 genel yazıcı adını taşıyan bağlantı başka bir betiğe gidiyor → RET', ZAMAN, () => {
    const f = kur()
    const baska = join(f.tmp, 'baska-dizin')
    mkdirSync(baska)
    const hedef = join(baska, 'hedef.mjs')
    writeFileSync(hedef, `/**\n * OPS-ONAY-NO: paket\n */\nimport ${JSON.stringify(pathToFileURL(join(f.dizin, '_ops-onay.mjs')).href)}\nconsole.log('GECTI')\n`)
    const baglanti = join(baska, 'veri-paketi-yaz.mjs')
    symlinkSync(hedef, baglanti)
    const r = spawnSync(process.execPath, [baglanti], { encoding: 'utf8', timeout: 60000 })
    expect(r.status).toBe(1)
    expect(r.stdout).not.toContain('GECTI')
  })

  it('başlıkta sayı taşıyan eski betikler aynen çalışır: numara sayıdır (genel yazıcı değil)', ZAMAN, () => {
    const f = kur()
    const eski = join(f.tmp, 'ops803-yaz.mjs')
    writeFileSync(eski, '/**\n * OPS-ONAY-NO: 803\n */\n')
    expect(f.karar(eski, ['--apply'])).toEqual({ red: null, isNo: '803' })
  })
})

describe('komut satırı: numara komut satırından verilemez, paket adı tek yerden çözülür', () => {
  it('S8 numara bayrağı bilinmeyen argümandır', () => {
    expect(() => argumanlar(['--onay-no', '908', '--paket', AD])).toThrow(/bilinmeyen argüman/)
    expect(() => paketAdi(['--onay-no=908', '--paket', AD])).toThrow(/bilinmeyen argüman/)
  })

  it('S23 yinelenen --paket reddedilir; kapı (paketAdi) ve yazıcı (argumanlar) aynı sonucu görür', () => {
    expect(() => argumanlar(['--paket', 'aaa', '--paket', 'bbb'])).toThrow(/yalnız bir kez/)
    expect(() => paketAdi(['--paket', 'aaa', '--paket', 'bbb'])).toThrow(/yalnız bir kez/)
    expect(paketAdi(['--apply', '--paket', AD])).toBe(argumanlar(['--apply', '--paket', AD]).paket)
  })

  it('S6 paket adı yol kaçırıyorsa reddedilir', () => {
    for (const y of ['../x', 'a/b', 'a b', 'a:b', '-x', 'AB', 'a']) expect(() => paketAdi(['--paket', y])).toThrow(/geçersiz|değer ister/)
  })
})
