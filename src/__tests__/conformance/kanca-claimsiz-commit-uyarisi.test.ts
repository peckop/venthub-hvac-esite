import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 60_000 })

/**
 * INV-SERIT-BILGI-1..2 · ARC-113 (OPS-120 madde 4, OPS onayı 12 Aralık).
 *
 * (1) Rolü çözülen müdür penceresi claim almak zorunda değildir: `who` satırı ⚠ yerine ◦ bilgi satırı olur;
 *     rolsüz/adsız pencerede ⚠ aynen kalır (gevşeme yalnız rolü kanıtlı pencerede).
 * (2) Uyarı risk anına taşınır: `claimsiz-commit-uyarisi.cjs` (PreToolUse Bash) claim'siz ve çok dosyalı `git commit` öncesi
 *     tek satır uyarır, BLOKLAMAZ. Net etki gevşetme değildir: uyarı "her turda gürültü"den "gerçek risk anı"na iner.
 */

const require_ = createRequire(import.meta.url)
const KANCA = path.resolve(__dirname, '../../../.claude/hooks/claimsiz-commit-uyarisi.cjs')

interface Pencere {
  pid: number | null
  cwd: string
  kind: string
  startedAt: number | null
  sessionId: string
  name: string
  status: string
}
interface Canlilik {
  birlestir: (c: Array<{ sid: string }>, p: Pencere[], simdi?: number) => { seritsiz: Pencere[] }
  ekSatirlar: (b: unknown, olcum: unknown, benSid?: string, simdi?: number) => string[]
}
interface Kanca {
  commitMi: (k: string) => boolean
  calismaAgaciMi: (k: string) => boolean
  hedefDizin: (cwd: string, k: string) => string
  karar: (g: { komut: string; agentId?: string; claimVar: boolean; sayi: number | null; esik?: number }) => { uyar: boolean; sebep: string }
}
const canlilik: Canlilik = require_('../../../scripts/board/canlilik.cjs')
const kanca: Kanca = require_(KANCA)

let tmp = ''

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'serit-bilgi-'))
})
afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

function pencere(sid: string, name: string, cwd: string): Pencere {
  return { pid: 1, cwd, kind: 'interactive', startedAt: 1_700_000_000_000, sessionId: sid, name, status: 'idle' }
}
function rolluDizin(agent: string): string {
  const d = fs.mkdtempSync(path.join(tmp, 'kok-'))
  fs.mkdirSync(path.join(d, '.claude'), { recursive: true })
  fs.writeFileSync(path.join(d, '.claude', 'settings.local.json'), JSON.stringify({ agent }), 'utf8')
  return d
}
function satirlar(pencereler: Pencere[]): string[] {
  const b = canlilik.birlestir([], pencereler)
  return canlilik.ekSatirlar(b, null, '')
}

describe('INV-SERIT-BILGI-1: rolü çözülen müdür penceresi bilgi satırı, rolsüz pencere uyarı', () => {
  it('departman rolü cwd settings.local.json agent anahtarından çözülür → ◦ bilgi, ⚠ yok', () => {
    const s = satirlar([pencere('s-a', 'Yetenek (yeni düzen)', rolluDizin('yetenek-pencere'))])
    expect(s.join('\n')).toContain('◦ŞERİTSİZ MÜDÜR PENCERESİ(YETENEK)')
    expect(s.join('\n')).not.toContain('⚠ŞERİTSİZ AÇIK PENCERE')
  })

  it('ops-pencere adı OPS olarak tanınır (miras anahtarlı worktree dahil)', () => {
    const s = satirlar([pencere('s-o', 'ops-pencere', os.tmpdir())])
    expect(s.join('\n')).toContain('◦ŞERİTSİZ MÜDÜR PENCERESİ(OPS)')
  })

  it('rolsüz ve adsız pencerede uyarı AYNEN kalır (gevşeme yalnız rolü kanıtlı pencerede)', () => {
    const s = satirlar([pencere('s-x', 'venthub-hvac-0a', os.tmpdir())])
    expect(s.join('\n')).toContain('⚠ŞERİTSİZ AÇIK PENCERE')
    expect(s.join('\n')).toContain('panoda claim yok')
    expect(s.join('\n')).not.toContain('MÜDÜR PENCERESİ')
  })

  it('karışık listede her pencere kendi sınıfına düşer', () => {
    const s = satirlar([pencere('s-a', 'Araç', rolluDizin('arac-pencere')), pencere('s-x', 'adsiz', os.tmpdir())]).join('\n')
    expect(s).toContain('MÜDÜR PENCERESİ(ARAC)')
    expect(s).toContain('⚠ŞERİTSİZ AÇIK PENCERE')
  })
})

describe('INV-SERIT-BILGI-2: claimsiz-commit-uyarisi kararı', () => {
  it('komut sınıflandırması', () => {
    expect(kanca.commitMi('git commit -m x')).toBe(true)
    expect(kanca.commitMi('git add . && git commit -F m.txt')).toBe(true)
    expect(kanca.commitMi('git -c core.x=1 commit -q')).toBe(true)
    expect(kanca.commitMi('git status')).toBe(false)
    expect(kanca.commitMi('git --no-pager commit -m x')).toBe(true)
    expect(kanca.commitMi('git commit-tree abc')).toBe(false)
    expect(kanca.commitMi('git -C /x commit -m y')).toBe(true)
    expect(kanca.hedefDizin(os.tmpdir(), 'git -C sub commit -m y')).toBe(path.resolve(os.tmpdir(), 'sub'))
    expect(kanca.hedefDizin(os.tmpdir(), 'git commit -m y')).toBe(os.tmpdir())
    expect(kanca.calismaAgaciMi('git add -A && git commit -m x')).toBe(true)
    expect(kanca.calismaAgaciMi('git commit -am x')).toBe(true)
    expect(kanca.calismaAgaciMi('git commit -m x')).toBe(false)
  })

  it('claimsiz + eşik ve üstü dosya → uyar; altı, claim var, alt ajan, commit değil, sayı yok → uyarmaz', () => {
    const g = { komut: 'git commit -m x', claimVar: false, sayi: 6 }
    expect(kanca.karar(g)).toEqual({ uyar: true, sebep: 'claimsiz-cok-dosya' })
    expect(kanca.karar({ ...g, sayi: 5 }).uyar).toBe(false)
    expect(kanca.karar({ ...g, claimVar: true }).uyar).toBe(false)
    expect(kanca.karar({ ...g, agentId: 'alt' }).uyar).toBe(false)
    expect(kanca.karar({ ...g, komut: 'git status' }).uyar).toBe(false)
    expect(kanca.karar({ ...g, sayi: null }).uyar).toBe(false)
  })
})

describe('INV-SERIT-BILGI-3: gerçek süreç, geçici depo ve geçici pano', () => {
  function depo(dosyaSayisi: number): string {
    const d = fs.mkdtempSync(path.join(tmp, 'repo-'))
    const g = (...a: string[]) => spawnSync('git', a, { cwd: d, encoding: 'utf8' })
    g('init', '-q')
    for (let i = 0; i < dosyaSayisi; i++) fs.writeFileSync(path.join(d, `f${i}.txt`), String(i), 'utf8')
    g('add', '-A')
    return d
  }
  function kos(cwd: string, sid: string, panoDizini: string, ek: Record<string, string> = {}) {
    return spawnSync(process.execPath, [KANCA], {
      input: JSON.stringify({ session_id: sid, tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, cwd }),
      encoding: 'utf8',
      env: { ...process.env, VENTHUB_BOARD_DIR: panoDizini, VENTHUB_CLAIMSIZ_COMMIT_KAPAT: '', ...ek },
    })
  }

  it('claimsiz pencere 6 dosyalı commit öncesi uyarı alır; çıkış 0 (bloklamaz)', () => {
    const r = kos(depo(6), 'pencere-1', fs.mkdtempSync(path.join(tmp, 'pano-')))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout)
    expect(c.hookSpecificOutput.hookEventName).toBe('PreToolUse')
    expect(c.hookSpecificOutput.additionalContext).toMatch(/CLAIMSIZ COMMIT.*6 dosya/)
  })

  it('3 dosyalı commit uyarmaz; vana uyarıyı kapatır; bozuk girdi fail-open', () => {
    const pano = fs.mkdtempSync(path.join(tmp, 'pano-'))
    expect(kos(depo(3), 'pencere-1', pano).stdout).toBe('')
    expect(kos(depo(6), 'pencere-1', pano, { VENTHUB_CLAIMSIZ_COMMIT_KAPAT: '1' }).stdout).toBe('')
    const bozuk = spawnSync(process.execPath, [KANCA], { input: 'bozuk', encoding: 'utf8' })
    expect(bozuk.status).toBe(0)
  })

  it('canlı claimi olan pencere uyarı almaz', () => {
    const pano = fs.mkdtempSync(path.join(tmp, 'pano-'))
    const board = path.resolve(__dirname, '../../../scripts/board/board.cjs')
    const c = spawnSync(process.execPath, [board, 'claim', '--sid', 'pencere-2', '--lane', 'arac', '--globs', 'scripts/**'], {
      encoding: 'utf8',
      env: { ...process.env, VENTHUB_BOARD_DIR: pano },
    })
    expect(c.status, c.stderr).toBe(0)
    expect(kos(depo(8), 'pencere-2', pano).stdout).toBe('')
  })
})
