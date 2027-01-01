// @vitest-environment node
//
// Kapı saf Node'dur (dosya sistemi); DOM ortamı yalnız maliyettir.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

/**
 * INV-TASIMA-2 · Gece ayar/git yedeği ve yeni veri yeri tarayıcısı (scripts/tasima/gunluk-yedek.cjs,
 * scripts/tasima/yeni-veri-tara.cjs) — ALT-253. Cetvel: docs/standards/makine-tasima-standard.md §3.2.
 *
 * NİÇİN VAR: "yedek düzenli alınıyorsa yeni gelişme kendiliğinden girer" iddiası iki yerde sessizce çürür:
 * (1) saklama yanlış dosyayı siler ya da hiç silmez, git aralığı hiç tetiklenmez; (2) envanter dışı yeni bir veri
 * klasörü tabana karışıp hiç uyarı vermez, ya da taban her gece yeniden yazılıp her şeyi "bilinen" yapar.
 * SABOTAJ etiketli kollar kapının gerçekten kırmızı verdiğini gösterir.
 */

const require_ = createRequire(import.meta.url)
const REPO = path.resolve(path.dirname(require_.resolve('../../../package.json')))
const TASIMA = path.join(REPO, 'scripts', 'tasima')

interface Yedek {
  ad: string
  mtimeMs: number
}
interface TarGpgSonuc {
  tarKod: number
  gpgKod: number
  tarHata: string
  gpgHata: string
}
interface GunlukModul {
  yedekler: (hedef: string, tur: 'ayar' | 'git') => Yedek[]
  gitGerekli: (hedef: string, gun: number, simdi?: number) => boolean
  budama: (hedef: string, tur: 'ayar' | 'git', tut: number) => string[]
  bayatTmpTemizle: (hedef: string) => string[]
  asimetrikGpgMi: (dosya: string) => boolean
  argAyir: (argv: string[]) => { hata?: string; tut?: number; gitGun?: number }
  tarGpg: (s: {
    ust: string
    ad: string
    cikis: string
    anahtar: string
    gpg: string
    sikistirma: boolean
    gpgOnArg?: string[]
    zamanAsimiMs?: number
  }) => Promise<TarGpgSonuc>
}
interface Girdi {
  etiket: string
  yol: string
  tur: string
}
interface TaraModul {
  tara: (kokler: Record<string, string>) => { yeni: Girdi[]; taranan: number }
  tabanlaKarsilastir: (
    r: { yeni: Girdi[] },
    tabanYolu: string,
    s?: { yenile?: boolean },
  ) => { yeni: Girdi[]; tabanda: number; tabanYazildi: boolean }
}

const G = require_(path.join(TASIMA, 'gunluk-yedek.cjs')) as GunlukModul
const T = require_(path.join(TASIMA, 'yeni-veri-tara.cjs')) as TaraModul

const gecici: string[] = []
function dizin(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-tasima-2-'))
  gecici.push(d)
  return d
}
afterEach(() => {
  for (const d of gecici.splice(0)) fs.rmSync(d, { recursive: true, force: true })
})

function dosya(d: string, ad: string, yasGun: number, icerik: string | Buffer = 'x'): string {
  const y = path.join(d, ad)
  fs.mkdirSync(path.dirname(y), { recursive: true })
  fs.writeFileSync(y, icerik)
  const t = new Date(Date.now() - yasGun * 86400000)
  fs.utimesSync(y, t, t)
  return y
}

// ═════════════════════════════════════════════════════════════════════════════
describe('INV-TASIMA-2 · gunluk-yedek saklama ve git aralığı', () => {
  it('budama yalnız o türün en yeni N dosyasını bırakır; başka türe ve yabancı dosyaya dokunmaz', () => {
    const d = dizin()
    for (let i = 0; i < 5; i++) dosya(d, `gunluk-ayar-2026120${i}T180000Z.tar.gpg`, 5 - i)
    dosya(d, 'gunluk-git-20261201T180000Z.tar.gpg', 9)
    dosya(d, 'gunluk-ayar-notlar.txt', 30)
    dosya(d, 'sirlar-20261201.tar.gpg', 30)
    const silinen = G.budama(d, 'ayar', 3)
    expect(silinen.sort()).toEqual(['gunluk-ayar-20261200T180000Z.tar.gpg', 'gunluk-ayar-20261201T180000Z.tar.gpg'])
    expect(fs.readdirSync(d).sort()).toEqual([
      'gunluk-ayar-20261202T180000Z.tar.gpg',
      'gunluk-ayar-20261203T180000Z.tar.gpg',
      'gunluk-ayar-20261204T180000Z.tar.gpg',
      'gunluk-ayar-notlar.txt',
      'gunluk-git-20261201T180000Z.tar.gpg',
      'sirlar-20261201.tar.gpg',
    ])
  })

  it('git yedeği: hiç yoksa gerekli; 7 günden yeni varsa değil; 7 gün (1 saat paylı) olunca gerekli', () => {
    const d = dizin()
    expect(G.gitGerekli(d, 7)).toBe(true)
    dosya(d, 'gunluk-git-a.tar.gpg', 3)
    expect(G.gitGerekli(d, 7)).toBe(false)
    const simdi = Date.now() + 4 * 86400000 - 30 * 60000 // en yeni yedek 7 gün eksi 30 dk yaşında
    expect(G.gitGerekli(d, 7, simdi)).toBe(true)
  })

  it('SABOTAJ — eski dosyaların mtime\'ı GELECEĞE çekilse bile budama yeni yedeği silmez (sıra addaki damgadan)', () => {
    const d = dizin()
    for (let i = 0; i < 3; i++) dosya(d, `gunluk-git-2026110${i}T180000Z.tar.gpg`, -30) // mtime 30 gün ileride
    dosya(d, 'gunluk-git-20261209T180000Z.tar.gpg', 0) // az önce yazılan
    const silinen = G.budama(d, 'git', 3)
    expect(silinen).toEqual(['gunluk-git-20261100T180000Z.tar.gpg'])
    expect(fs.existsSync(path.join(d, 'gunluk-git-20261209T180000Z.tar.gpg'))).toBe(true)
  })

  it('önceki kesintiden kalan yarım .tmp silinir; başka dosyaya dokunulmaz', () => {
    const d = dizin()
    dosya(d, 'gunluk-ayar-20261208T180000Z.tar.gpg.tmp', 1)
    dosya(d, 'gunluk-ayar-20261208T180000Z.tar.gpg', 1)
    dosya(d, 'sirlar-20261208.tar.gpg.tmp', 1)
    expect(G.bayatTmpTemizle(d)).toEqual(['gunluk-ayar-20261208T180000Z.tar.gpg.tmp'])
    expect(fs.readdirSync(d).sort()).toEqual(['gunluk-ayar-20261208T180000Z.tar.gpg', 'sirlar-20261208.tar.gpg.tmp'])
  })

  it('SABOTAJ — gpg girdiyi okumadan çıkarsa (EPIPE) süreç çökmez; söz hata koduyla çözülür', async () => {
    const ust = dizin()
    const ad = 'paket'
    // borunun tamponunu aşacak kadar veri: gpg çıkınca tar yazmaya devam eder ve EPIPE doğar
    dosya(path.join(ust, ad), 'buyuk.bin', 0, Buffer.alloc(8 * 1024 * 1024, 1))
    const cikis = path.join(dizin(), 'cikti.tar.gpg.tmp')
    const r = await G.tarGpg({
      ust,
      ad,
      cikis,
      anahtar: 'A'.repeat(40),
      gpg: process.execPath, // sahte gpg: node -e ile hemen 2 koduyla çıkar, stdin'i hiç okumaz
      gpgOnArg: ['-e', 'process.exit(2)', '--'],
      sikistirma: true,
      zamanAsimiMs: 60_000,
    })
    expect(r.gpgKod).toBe(2)
    expect(r.tarKod === 0 && r.gpgKod === 0).toBe(false)
    expect(fs.existsSync(cikis)).toBe(false)
  })

  it('SABOTAJ — gpg ANINDA çıkarsa (tar ilk yazısından önce, EPIPE doğmadan) söz zaman aşımını beklemez (ALT-499)', async () => {
    // Kök sebep: gpg çıkışı tar'ın ilk yazısından önceyse boru EPIPE'siz kapanır, pipe() tar.stdout'u bırakır, tar tamponda
    // bloke kalır ve söz zaman aşımına kadar çözülmezdi (Windows'ta 12 denemenin 10'unda ölçüldü). Node başlatmak yavaş olduğu için
    // yarış ancak kabuğun anında çıkmasıyla tetiklenir; birkaç tur yarışı olasılıktan çıkarır.
    const [gpg, onArg] = process.platform === 'win32' ? ['cmd.exe', ['/c', 'exit', '2', '&']] : ['sh', ['-c', 'exit 2', '--']]
    for (let i = 0; i < 6; i++) {
      const ust = dizin()
      dosya(path.join(ust, 'paket'), 'buyuk.bin', 0, Buffer.alloc(8 * 1024 * 1024, 1))
      const cikis = path.join(dizin(), 'cikti.tar.gpg.tmp')
      const t0 = Date.now()
      const r = await G.tarGpg({ ust, ad: 'paket', cikis, anahtar: 'A'.repeat(40), gpg, gpgOnArg: onArg, sikistirma: true, zamanAsimiMs: 15_000 })
      expect(r.gpgKod).toBe(2)
      expect(r.tarHata).not.toContain('zaman aşımı')
      expect(Date.now() - t0).toBeLessThan(10_000)
      expect(fs.existsSync(cikis)).toBe(false)
    }
  })

  it('çıktı yolu gpg argümanına girmez: kesme işaretli hedef ("Drive\'ım") doğru dosyaya yazılır', async () => {
    const ust = dizin()
    dosya(path.join(ust, 'p'), 'a.txt', 0, 'veri')
    const hedef = path.join(dizin(), "Drive'ım")
    fs.mkdirSync(hedef)
    const cikis = path.join(hedef, 'c.tar.gpg.tmp')
    const r = await G.tarGpg({
      ust,
      ad: 'p',
      cikis,
      anahtar: 'A'.repeat(40),
      gpg: process.execPath, // sahte gpg: stdin'i stdout'a aktarır; yol argümanda olsaydı burada kullanılamazdı
      gpgOnArg: ['-e', 'process.stdin.pipe(process.stdout)', '--'],
      sikistirma: true,
      zamanAsimiMs: 60_000,
    })
    expect(r.tarKod).toBe(0)
    expect(r.gpgKod).toBe(0)
    expect(fs.statSync(cikis).size).toBeGreaterThan(0)
  })

  it('zaman aşımı: asılı gpg sonsuz bekletmez, söz -1 ile çözülür', async () => {
    const ust = dizin()
    dosya(path.join(ust, 'p'), 'a.txt', 0, 'x')
    const r = await G.tarGpg({
      ust,
      ad: 'p',
      cikis: path.join(dizin(), 'c.tmp'),
      anahtar: 'A'.repeat(40),
      gpg: process.execPath,
      gpgOnArg: ['-e', 'setInterval(()=>{},1000)', '--'], // stdin'i okumadan asılı kalır
      sikistirma: true,
      zamanAsimiMs: 1500,
    })
    expect(r.gpgKod === 0).toBe(false)
    expect(r.tarHata).toMatch(/zaman aşımı/)
  })

  it('çıktı doğrulaması: OpenPGP etiket 1 (açık anahtarla şifreli) kabul; düz tar ve simetrik paket (etiket 3) RED', () => {
    const d = dizin()
    expect(G.asimetrikGpgMi(dosya(d, 'a', 0, Buffer.from([0x85, 0x01, 0x0c])))).toBe(true) // eski biçim, etiket 1
    expect(G.asimetrikGpgMi(dosya(d, 'b', 0, Buffer.from([0xc1, 0x01])))).toBe(true) // yeni biçim, etiket 1
    expect(G.asimetrikGpgMi(dosya(d, 'c', 0, Buffer.from([0x8c, 0x0d])))).toBe(false) // etiket 3: parolalı simetrik
    expect(G.asimetrikGpgMi(dosya(d, 'd', 0, 'ustar düz tar başlığı'))).toBe(false) // SABOTAJ: düz paket Drive'a gitmez
  })

  it('anahtar adıyla değil 40 haneli parmak iziyle seçilir; zorunlu bayraklar ve tanımsız bayrak hata', () => {
    expect(G.argAyir(['--hedef', 'x', '--anahtar', 'VentHub Yedek']).hata).toMatch(/parmak izi/)
    expect(G.argAyir(['--hedef', 'x']).hata).toMatch(/zorunlu/)
    expect(G.argAyir(['--hedef', 'x', '--anahtar', 'A'.repeat(40), '--bilinmez', '1']).hata).toMatch(/tanımsız/)
    expect(G.argAyir(['--hedef', 'x', '--anahtar', 'A'.repeat(40)])).toMatchObject({ tut: 3, gitGun: 7 })
    // düz paketin yazıldığı geçici kök hedefin içinde olamaz (düz sır Drive'a düşerdi)
    const h = dizin()
    expect(G.argAyir(['--hedef', h, '--anahtar', 'A'.repeat(40), '--gecici', path.join(h, 'g')]).hata).toMatch(/--gecici/)
    expect(G.argAyir(['--hedef', h, '--anahtar', 'A'.repeat(40), '--gecici', h]).hata).toMatch(/--gecici/)
  })
})

// ═════════════════════════════════════════════════════════════════════════════
describe('INV-TASIMA-2 · yeni veri yeri tarayıcısı', () => {
  function sahteEv(): Record<string, string> {
    const ev = dizin()
    const appdata = path.join(ev, 'AppData', 'Roaming')
    fs.mkdirSync(path.join(ev, '.claude', 'agent-memory'), { recursive: true }) // envanterde
    fs.mkdirSync(path.join(ev, '.claude', 'plugins'), { recursive: true }) // DISARIDA
    fs.mkdirSync(path.join(ev, '.claude', 'yeni-arac-verisi'), { recursive: true }) // YENİ
    fs.writeFileSync(path.join(ev, '.claude', 'gevsek.journal.tmp-1'), 'x') // gevşek dosya: gürültü, sayılmaz
    fs.mkdirSync(path.join(ev, '.wrongstack', 'projects', 'p1'), { recursive: true })
    fs.writeFileSync(path.join(ev, '.wrongstack', 'projects', 'p1', 'yeni.db'), 'x') // YENİ .db (envanter .wrongstack'i kapsar mı?)
    fs.mkdirSync(path.join(appdata, 'Claude'), { recursive: true })
    fs.writeFileSync(path.join(appdata, 'Claude', 'claude_desktop_config.json'), '{}')
    return { ev, appdata, tmp: path.join(ev, 'tmp'), depo: path.join(ev, 'venthub-hvac') }
  }

  it('envanterdeki ve DISARIDA listesindeki klasör yeni sayılmaz; envanter dışı klasör YENİ; gevşek dosya sayılmaz', () => {
    const k = sahteEv()
    const r = T.tara(k)
    const yollar = r.yeni.map((y) => `${y.etiket}/${y.yol}`)
    expect(yollar).toContain('ev/.claude/yeni-arac-verisi')
    expect(yollar).not.toContain('ev/.claude/agent-memory')
    expect(yollar).not.toContain('ev/.claude/plugins')
    expect(yollar.some((y) => y.includes('journal.tmp'))).toBe(false)
    // ~/.wrongstack envanterde (posta parçası tüm .wrongstack'i alır): altındaki .db yeni değildir
    expect(yollar.some((y) => y.endsWith('yeni.db'))).toBe(false)
  })

  it('taban: ilk koşu yazar ve uyarı vermez; sonra yalnız tabandan SONRA çıkan girdi YENİ', () => {
    const k = sahteEv()
    const taban = path.join(dizin(), 'taban.json')
    const ilk = T.tabanlaKarsilastir(T.tara(k), taban)
    expect(ilk.tabanYazildi).toBe(true)
    expect(ilk.yeni).toHaveLength(0)
    fs.mkdirSync(path.join(k.ev, '.claude', 'sonradan-gelen'), { recursive: true })
    const ikinci = T.tabanlaKarsilastir(T.tara(k), taban)
    expect(ikinci.tabanYazildi).toBe(false)
    expect(ikinci.yeni.map((y) => y.yol)).toEqual(['.claude/sonradan-gelen'])
  })

  it('SABOTAJ — taban her koşuda yeniden yazılsaydı yeni girdi hiç görünmezdi: yalnız --taban-yenile yeniden yazar', () => {
    const k = sahteEv()
    const taban = path.join(dizin(), 'taban.json')
    T.tabanlaKarsilastir(T.tara(k), taban)
    fs.mkdirSync(path.join(k.ev, '.claude', 'sonradan-gelen'), { recursive: true })
    // iki ardışık normal koşu: ikisi de YENİ görür (taban sessizce büyümez)
    expect(T.tabanlaKarsilastir(T.tara(k), taban).yeni).toHaveLength(1)
    expect(T.tabanlaKarsilastir(T.tara(k), taban).yeni).toHaveLength(1)
    // bilinçli yenileme sonrası bilinen olur
    T.tabanlaKarsilastir(T.tara(k), taban, { yenile: true })
    expect(T.tabanlaKarsilastir(T.tara(k), taban).yeni).toHaveLength(0)
  })

  it('bozuk taban dosyası sessizce sıfırlanmaz: hata fırlatır', () => {
    const k = sahteEv()
    const taban = path.join(dizin(), 'taban.json')
    fs.writeFileSync(taban, '{bozuk')
    expect(() => T.tabanlaKarsilastir(T.tara(k), taban)).toThrow(/taban okunamadı/)
    // geçerli JSON ama boş içerik (null) de sessizce sıfırlanmaz
    fs.writeFileSync(taban, 'null')
    expect(() => T.tabanlaKarsilastir(T.tara(k), taban)).toThrow(/taban biçimi geçersiz/)
  })
})
