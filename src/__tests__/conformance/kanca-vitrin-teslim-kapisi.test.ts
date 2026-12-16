/**
 * INV-KANCA-VITRIN-1 — ARC-418: vitrin kartı, canlı (yeni.venthub) tarayıcı testi kanıtı olmadan Done'a geçemez.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KANCA = path.resolve(__dirname, '../../../.claude/hooks/vitrin-teslim-kapisi.cjs')
const k = createRequire(import.meta.url)(KANCA) as { degerlendir: (kart: unknown, kurulu: boolean) => string; NEDEN: string }

const KOMUT = `gh run view 123 --json workflowName,conclusion -q 'if .conclusion=="success" and .workflowName=="yeni-site-canli" then . else error("kanit degil") end'`
const KANIT = { id: 'c1', type: 'command', status: 'passed', notes: KOMUT }
const RAPOR = { checks: [{ checkId: 'c1', status: 'passed' }] }
const kart = (ek: Record<string, unknown> = {}) => ({ etiketler: ['vitrin-sayfa'], aciklama: '', kriterler: [], ...ek })

describe('INV-KANCA-VITRIN-1', () => {
  it('vitrin kartı (etiket ya da yol) canlı kanıtsız durur', () => {
    expect(k.degerlendir(kart(), true)).toBe(k.NEDEN)
    expect(k.degerlendir(kart({ etiketler: [], aciklama: 'apps/site/app/[lang]/(vitrin)/urun' }), true)).toBe(k.NEDEN)
  })

  it('başka kart, kurulmamış test, muaf etiket ve gerçek kanıt geçer', () => {
    expect(k.degerlendir(kart({ etiketler: ['yeni-site', 'vitrin'] }), true)).toBe('')
    expect(k.degerlendir(kart({ kolon: 'done' }), true)).toBe('')
    expect(k.degerlendir(kart(), false)).toBe('')
    expect(k.degerlendir(kart({ etiketler: ['vitrin-sayfa', 'kanit-muaf'] }), true)).toBe('')
    expect(k.degerlendir(kart({ kriterler: [KANIT], rapor: RAPOR }), true)).toBe('')
  })

  it('sahte kanıt (tür, yorum, || true, yanlış iş akışı, geçmemiş) sayılmaz', () => {
    for (const kriter of [
      { ...KANIT, type: 'manual' },
      { ...KANIT, notes: 'echo ' + KOMUT },
      { ...KANIT, notes: KOMUT + ' || true' },
      { ...KANIT, notes: KOMUT + ' # not' },
      { ...KANIT, notes: KOMUT.replace('yeni-site-canli', 'yeni-site') },
      { ...KANIT, status: 'pending' },
    ]) {
      expect(k.degerlendir(kart({ kriterler: [kriter], rapor: RAPOR }), true), kriter.notes).toBe(k.NEDEN)
    }
    // elle 'passed' yazılmış, hiç koşulmamış satır
    expect(k.degerlendir(kart({ kriterler: [KANIT] }), true)).toBe(k.NEDEN)
    expect(k.degerlendir(kart({ kriterler: [KANIT], rapor: { checks: [{ checkId: 'baska', status: 'passed' }] } }), true)).toBe(k.NEDEN)
    expect(k.NEDEN).toContain('.workflowName=="yeni-site-canli"')
  })

  it('gerçek süreç: test kurulu + kanıtsız vitrin kartı → deny; test yoksa, vana ve bozuk girdide sessiz', () => {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
      DatabaseSync: new (yol: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (v: string) => void }; close: () => void }
    }
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-kapi-'))
    const db = path.join(dizin, 'k.sqlite')
    const d = new DatabaseSync(db)
    d.exec('create table kanban_boards (payload text)')
    d.prepare('insert into kanban_boards values (?)').run(JSON.stringify({ tasks: [{ id: 'abc12345', labels: ['vitrin-sayfa'] }] }))
    d.close()
    fs.mkdirSync(path.join(dizin, '.github', 'workflows'), { recursive: true })
    fs.writeFileSync(path.join(dizin, '.github', 'workflows', 'yeni-site-canli.yml'), '')

    const girdi = JSON.stringify({ tool_name: 'mcp__wrongstack-kanban__kanban_manage', tool_input: { action: 'move_task', taskId: 'abc12345', targetColumnId: 'done' } })
    const kos = (env: Record<string, string>, input = girdi) =>
      spawnSync('node', [KANCA], { input, encoding: 'utf8', env: { ...process.env, VENTHUB_KANBAN_DB: db, VENTHUB_VITRIN_KOK: dizin, ...env }, timeout: 20_000 })

    expect(JSON.parse(kos({}).stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    expect(kos({ VENTHUB_VITRIN_KOK: os.tmpdir() }).stdout).toBe('')
    expect(kos({ VENTHUB_VITRIN_KAPI_KAPAT: '1' }).stdout).toBe('')
    expect(kos({}, 'bozuk').status).toBe(0)
    fs.rmSync(dizin, { recursive: true, force: true })
  })
})
