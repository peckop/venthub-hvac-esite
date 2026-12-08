/**
 * INV-KANCA-BAGLAM-YAKIN-1 · ARC-372: "COMPACT YAKIN" uyarısı araç çağrısından sonra da gelir, doluluk başına bir kez;
 * compact sonrası (eşik altı) sıfırlanır, ikinci dolulukta yine gelir. Alt ajan sessiz.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'baglam-yakin-arac.cjs')
const k = gerek(KANCA) as {
  karar: (t: unknown, p: number, v: boolean) => { uyari: string | null; isaret: string | null }
  calistir: (g: Record<string, unknown>, dizin: string) => string | null
}
const bd = gerek(path.join(KOK, '.claude', 'hooks', 'baglam-doluluk.cjs')) as { COMPACT_SONRASI: string; esikler: (p: number) => { yakin: number } }

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'baglam-yakin-'))
afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))

const cevap = (t: number) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: t } } })
const sinir = JSON.stringify({ type: 'system', subtype: 'compact_boundary' })
const kayit = (ad: string, satirlar: string[]) => {
  const p = path.join(gecici, ad)
  fs.writeFileSync(p, satirlar.join('\n') + '\n')
  return p
}

describe('INV-KANCA-BAGLAM-YAKIN-1 · karar', () => {
  it('uyarı eşiği 430k (1M pencere)', () => {
    expect(bd.esikler(1_000_000).yakin).toBe(430_000)
  })
  it('eşik üstü ilk kez uyarır ve işaret yazar; işaret varken susar; eşik altı ve compact sonrası işareti siler', () => {
    const ilk = k.karar(440_000, 1_000_000, false)
    expect(ilk.uyari).toMatch(/COMPACT YAKIN/)
    expect(ilk.isaret).toBe('yaz')
    expect(k.karar(480_000, 1_000_000, true)).toEqual({ uyari: null, isaret: null })
    expect(k.karar(429_999, 1_000_000, true)).toEqual({ uyari: null, isaret: 'sil' })
    expect(k.karar(430_000, 1_000_000, false).isaret).toBe('yaz')
    expect(k.karar(bd.COMPACT_SONRASI, 1_000_000, true)).toEqual({ uyari: null, isaret: 'sil' })
    expect(k.karar(100_000, 1_000_000, false)).toEqual({ uyari: null, isaret: null })
    expect(k.karar(null, 1_000_000, true)).toEqual({ uyari: null, isaret: null })
  })
})

describe('INV-KANCA-BAGLAM-YAKIN-1 · oturum döngüsü', () => {
  it('doluluk → bir kez uyarı → compact → yeniden doluluk → yine uyarı; alt ajan sessiz', () => {
    const dizin = fs.mkdtempSync(path.join(gecici, 'pano-'))
    const g = (yol: string, ek: Record<string, unknown> = {}) => ({ session_id: 'oturum-1', transcript_path: yol, ...ek })
    const dolu = kayit('a.jsonl', [cevap(100_000), cevap(445_000)])
    expect(k.calistir(g(dolu, { agent_id: 'alt' }), dizin)).toBeNull()
    expect(k.calistir(g(dolu), dizin)).toMatch(/COMPACT YAKIN/)
    expect(k.calistir(g(dolu), dizin)).toBeNull()
    const sonra = kayit('b.jsonl', [cevap(445_000), sinir])
    expect(k.calistir(g(sonra), dizin)).toBeNull()
    expect(k.calistir(g(kayit('c.jsonl', [sinir, cevap(60_000)])), dizin)).toBeNull()
    expect(k.calistir(g(kayit('d.jsonl', [sinir, cevap(60_000), cevap(450_000)])), dizin)).toMatch(/COMPACT YAKIN/)
  })

  it('süreç: PostToolUse çıktısı biçimli; vana ve bozuk girdi sessiz, çıkış 0', () => {
    const dizin = fs.mkdtempSync(path.join(gecici, 'pano-'))
    const girdi = JSON.stringify({ session_id: 'oturum-2', transcript_path: kayit('e.jsonl', [cevap(450_000)]) })
    const kos = (input: string, env: Record<string, string> = {}) =>
      spawnSync(process.execPath, [KANCA], { input, encoding: 'utf8', env: { ...process.env, VENTHUB_BOARD_DIR: dizin, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '', ...env } })
    const r = kos(girdi)
    expect(r.status).toBe(0)
    const cikti = JSON.parse(r.stdout).hookSpecificOutput
    expect(cikti.hookEventName).toBe('PostToolUse')
    expect(cikti.additionalContext).toMatch(/COMPACT YAKIN/)
    expect(kos(girdi.replace('oturum-2', 'oturum-3'), { VENTHUB_BAGLAM_YAKIN_ARAC_KAPAT: '1' }).stdout).toBe('')
    const b = kos('{bozuk')
    expect(b.status).toBe(0)
    expect(b.stdout).toBe('')
  })

  it('settings.json: PostToolUse "*" kaydı ve zaman aşımı var', () => {
    const h = JSON.parse(fs.readFileSync(path.join(KOK, '.claude', 'settings.json'), 'utf8')).hooks.PostToolUse as {
      matcher: string
      hooks: { command: string; timeout?: number }[]
    }[]
    const m = h.find((x) => x.hooks.some((y) => y.command.includes('baglam-yakin-arac.cjs')))
    expect(m?.matcher).toBe('*')
    expect(m?.hooks.find((y) => y.command.includes('baglam-yakin-arac.cjs'))?.timeout).toBeLessThanOrEqual(5)
  })
})
