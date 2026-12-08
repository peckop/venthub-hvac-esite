import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ARAC-MOD-YEDEK-1 · mod deposu yedeği (ARC-134). Gerçek GitHub deposuna DOKUNMAZ: yerel çıplak depo uzak sayılır.
 * Sabotaj kolları: sır kalıbı commit'lenmez, uzak yoksa sessiz yeşil yok, itme düşerse hata.
 */
const req = createRequire(import.meta.url)
const M = req(path.resolve(__dirname, '../../../scripts/arac/mod-yedek.cjs')) as {
  yedekle: (p: { dir: string; push?: boolean }) => { durum: string; push?: boolean }
  UZAK_DAL: string
}

const git = (dir: string, ...a: string[]) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim()

function kur(uzakla: boolean) {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-mod-yedek-'))
  const dir = path.join(kok, 'mods')
  const uzak = path.join(kok, 'uzak.git')
  fs.mkdirSync(dir)
  git(dir, 'init', '-q', '-b', 'master')
  git(dir, 'config', 'user.email', 't@t')
  git(dir, 'config', 'user.name', 't')
  fs.writeFileSync(path.join(dir, 'a.txt'), 'bir')
  if (uzakla) {
    execFileSync('git', ['init', '-q', '--bare', uzak])
    git(dir, 'remote', 'add', 'origin', uzak)
  }
  return { kok, dir, uzak }
}

describe('INV-ARAC-MOD-YEDEK-1', () => {
  it('değişiklik commit edilir ve yedek dalına itilir; değişiklik yoksa yeni commit yok', () => {
    const s = kur(true)
    const r = M.yedekle({ dir: s.dir })
    expect(r).toEqual({ durum: 'commit', push: true })
    expect(git(s.uzak, 'log', '-1', '--format=%s', M.UZAK_DAL)).toMatch(/^mod yedek /)
    const once = git(s.dir, 'rev-list', '--count', 'HEAD')
    M.yedekle({ dir: s.dir })
    expect(git(s.dir, 'rev-list', '--count', 'HEAD')).toBe(once)
    fs.rmSync(s.kok, { recursive: true, force: true })
  })

  it('SABOTAJ: sır kalıbı içeren dosya commit edilmez ve indeks temizlenir', () => {
    const s = kur(true)
    fs.writeFileSync(path.join(s.dir, 'gizli.txt'), 'ghp_' + 'a'.repeat(36))
    expect(M.yedekle({ dir: s.dir }).durum).toBe('sir-kalibi')
    expect(git(s.dir, 'status', '--porcelain')).toContain('gizli.txt')
    expect(() => git(s.dir, 'rev-parse', '--verify', 'HEAD')).toThrow()
    fs.rmSync(s.kok, { recursive: true, force: true })
  })

  it('SABOTAJ: uzak depo yoksa yok-uzak (sessiz yeşil değil); --yerel itmeden commit eder', () => {
    const s = kur(false)
    expect(M.yedekle({ dir: s.dir }).durum).toBe('yok-uzak')
    expect(M.yedekle({ dir: s.dir, push: false }).durum).toBe('yerel')
    expect(git(s.dir, 'rev-list', '--count', 'HEAD')).toBe('1')
    fs.rmSync(s.kok, { recursive: true, force: true })
  })

  it('SABOTAJ: itme düşerse hata döner', () => {
    const s = kur(true)
    fs.rmSync(s.uzak, { recursive: true, force: true })
    expect(M.yedekle({ dir: s.dir }).durum).toBe('hata')
    fs.rmSync(s.kok, { recursive: true, force: true })
  })

  it('yedek dalı zaten checkout ise de itilir (branch -f hatası yok)', () => {
    const s = kur(true)
    git(s.dir, 'add', '-A')
    git(s.dir, 'commit', '-q', '-m', 'ilk')
    git(s.dir, 'checkout', '-q', '-b', M.UZAK_DAL)
    fs.writeFileSync(path.join(s.dir, 'b.txt'), 'iki')
    expect(M.yedekle({ dir: s.dir })).toEqual({ durum: 'commit', push: true })
    expect(git(s.uzak, 'log', '-1', '--format=%s', M.UZAK_DAL)).toMatch(/^mod yedek /)
    fs.rmSync(s.kok, { recursive: true, force: true })
  })

  it('depo olmayan dizin yok-depo', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-mod-yedek-yok-'))
    expect(M.yedekle({ dir: d }).durum).toBe('yok-depo')
    fs.rmSync(d, { recursive: true, force: true })
  })
})

/**
 * INV-ARAC-MOD-YEDEK-2 · ARC-253: tek mekanizma iki hedef (mods + olcum) ve TETİK. 15 Kasım-8 Aralık arası mod yedeği
 * hiç alınmamıştı: betik vardı, tetiği yoktu. Gerçek ~/mods, ~/VentHub-Olcum-Arsiv ve GitHub'a DOKUNULMAZ (ortam değişkenleri).
 */
describe('INV-ARAC-MOD-YEDEK-2: ölçüm arşivi hedefi ve tetik', () => {
  const M2 = M as unknown as {
    tetikKarar: (p: { sonYedek?: string; sonDeneme?: string; simdi: Date }) => boolean
    kos: (argv: string[], s?: { simdi?: Date; yaz?: (s: string) => void }) => number
    HEDEFLER: Record<string, unknown>
  }
  const H = req(path.resolve(__dirname, '../../../scripts/hijyen/hafiza-yedek.cjs')) as {
    arsivYedekTetikle: (olay: string, secenek: object | undefined, baslat: (b: string, a: string[]) => void) => boolean
  }
  const simdi = new Date('2026-12-08T20:00:00Z')
  const once = (sn: number) => new Date(simdi.getTime() - sn * 1000).toISOString()

  it('tetik kararı: kayıt yok ya da 24 saat → evet; 24 saatten taze → hayır; son deneme 10 dk içindeyse → hayır', () => {
    expect(M2.tetikKarar({ simdi })).toBe(true)
    expect(M2.tetikKarar({ sonYedek: once(25 * 3600), simdi })).toBe(true)
    expect(M2.tetikKarar({ sonYedek: once(3600), simdi })).toBe(false)
    expect(M2.tetikKarar({ sonYedek: once(25 * 3600), sonDeneme: once(60), simdi })).toBe(false)
    expect(M2.tetikKarar({ sonYedek: 'bozuk', simdi })).toBe(true)
  })

  it('iki hedef tanımlı; --hedef olcum yalnız ölçüm arşivini yedekler, --tetik ikinci koşuda "gerek yok" der', () => {
    expect(Object.keys(M2.HEDEFLER).sort()).toEqual(['mods', 'olcum'])
    const s = kur(true)
    const durum = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-mod-durum-'))
    const eski = { o: process.env.OLCUM_ARSIV_DIZINI, d: process.env.MOD_DURUM_DIZINI }
    process.env.OLCUM_ARSIV_DIZINI = s.dir
    process.env.MOD_DURUM_DIZINI = durum
    try {
      const cikti: string[] = []
      expect(M2.kos(['--hedef', 'olcum', '--tetik'], { simdi, yaz: (x) => cikti.push(x) })).toBe(0)
      expect(cikti.join('')).toContain('olcum: commit')
      expect(git(s.uzak, 'log', '-1', '--format=%s', M.UZAK_DAL)).toMatch(/^olcum arsiv yedek /)
      const kayit = JSON.parse(fs.readFileSync(path.join(durum, 'olcum-arsiv-yedek.json'), 'utf8')) as { seviye: string; sonYedek: string }
      expect(kayit.seviye).toBe('iyi')
      expect(kayit.sonYedek).toBe(simdi.toISOString())
      // Mod hedefinin durum dosyası yazılmadı (yalnız seçilen hedef).
      expect(fs.existsSync(path.join(durum, 'mod-yedek.json'))).toBe(false)
      const ikinci: string[] = []
      M2.kos(['--hedef', 'olcum', '--tetik'], { simdi: new Date(simdi.getTime() + 3600_000), yaz: (x) => ikinci.push(x) })
      expect(ikinci.join('')).toContain('olcum: gerek yok')
      expect(M2.kos(['--hedef', 'yok-boyle'], { simdi, yaz: () => {} })).toBe(1)
    } finally {
      if (eski.o === undefined) delete process.env.OLCUM_ARSIV_DIZINI
      else process.env.OLCUM_ARSIV_DIZINI = eski.o
      if (eski.d === undefined) delete process.env.MOD_DURUM_DIZINI
      else process.env.MOD_DURUM_DIZINI = eski.d
      fs.rmSync(s.kok, { recursive: true, force: true })
      fs.rmSync(durum, { recursive: true, force: true })
    }
  })

  it('SABOTAJ: yedek düşerse durum dosyası hata yazar (sessiz yeşil yok)', () => {
    const s = kur(true)
    fs.rmSync(s.uzak, { recursive: true, force: true })
    const durum = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-mod-durum-'))
    const eski = { o: process.env.OLCUM_ARSIV_DIZINI, d: process.env.MOD_DURUM_DIZINI }
    process.env.OLCUM_ARSIV_DIZINI = s.dir
    process.env.MOD_DURUM_DIZINI = durum
    try {
      expect(M2.kos(['--hedef', 'olcum'], { simdi, yaz: () => {} })).toBe(1)
      const kayit = JSON.parse(fs.readFileSync(path.join(durum, 'olcum-arsiv-yedek.json'), 'utf8')) as { seviye: string; ozet: string; sonYedek?: string }
      expect(kayit.seviye).toBe('hata')
      expect(kayit.ozet).toContain('ALINAMADI')
      expect(kayit.sonYedek).toBeUndefined()
    } finally {
      if (eski.o === undefined) delete process.env.OLCUM_ARSIV_DIZINI
      else process.env.OLCUM_ARSIV_DIZINI = eski.o
      if (eski.d === undefined) delete process.env.MOD_DURUM_DIZINI
      else process.env.MOD_DURUM_DIZINI = eski.d
      fs.rmSync(s.kok, { recursive: true, force: true })
      fs.rmSync(durum, { recursive: true, force: true })
    }
  })

  it('tetik kancası: yalnız SessionStart başlatır; test dizini verilmişse ve vana kapalıysa başlatmaz', () => {
    const cagri: string[][] = []
    const baslat = (b: string, a: string[]) => {
      cagri.push([path.basename(b), ...a])
    }
    const eski = process.env.VENTHUB_ARSIV_YEDEK_KAPAT
    const eskiHafiza = process.env.HAFIZA_DIZINI
    delete process.env.VENTHUB_ARSIV_YEDEK_KAPAT
    delete process.env.HAFIZA_DIZINI
    try {
      expect(H.arsivYedekTetikle('SessionStart', undefined, baslat)).toBe(true)
      expect(cagri).toEqual([['mod-yedek.cjs', '--tetik']])
      expect(H.arsivYedekTetikle('UserPromptSubmit', undefined, baslat)).toBe(false)
      expect(H.arsivYedekTetikle('SessionStart', { dir: 'x' }, baslat)).toBe(false)
      // Test ya da elle yönlendirilmiş koşu (HAFIZA_DIZINI) gerçek depoları uzak depoya itmez.
      process.env.HAFIZA_DIZINI = 'x'
      expect(H.arsivYedekTetikle('SessionStart', undefined, baslat)).toBe(false)
      delete process.env.HAFIZA_DIZINI
      process.env.VENTHUB_ARSIV_YEDEK_KAPAT = '1'
      expect(H.arsivYedekTetikle('SessionStart', undefined, baslat)).toBe(false)
      expect(cagri).toHaveLength(1)
      // Başlatıcı hata atsa da kanca düşmez (fail-open).
      delete process.env.VENTHUB_ARSIV_YEDEK_KAPAT
      expect(H.arsivYedekTetikle('SessionStart', undefined, () => { throw new Error('x') })).toBe(false)
    } finally {
      if (eski === undefined) delete process.env.VENTHUB_ARSIV_YEDEK_KAPAT
      else process.env.VENTHUB_ARSIV_YEDEK_KAPAT = eski
      if (eskiHafiza === undefined) delete process.env.HAFIZA_DIZINI
      else process.env.HAFIZA_DIZINI = eskiHafiza
    }
  })
})
