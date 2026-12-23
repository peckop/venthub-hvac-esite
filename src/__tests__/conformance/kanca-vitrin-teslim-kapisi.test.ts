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
const k = createRequire(import.meta.url)(KANCA) as { degerlendir: (kart: unknown, kurulu: boolean) => string; kabulReddi: (kart: unknown) => string; NEDEN: string; komutSablonu: (no: string) => string }

const KOMUT = k.komutSablonu('123')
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
      // ALT-384: yalnız koşu sonucuna bakan eski komut (test adımı şartsız) artık kanıt DEĞİL; "yerine geçildi" ya da boş koşu Done açmasın
      { ...KANIT, notes: "gh run view 123 --json workflowName,conclusion -q 'if .conclusion==\"success\" and .workflowName==\"yeni-site-canli\" then . else error(\"kanit degil\") end'" },
      { ...KANIT, notes: KOMUT.replace('Yayındaki sitede tarayıcı testleri', 'Başka adım') },
      { ...KANIT, notes: KOMUT.replace('==1', '>=0') },
    ]) {
      expect(k.degerlendir(kart({ kriterler: [kriter], rapor: RAPOR }), true), kriter.notes).toBe(k.NEDEN)
    }
    // elle 'passed' yazılmış, hiç koşulmamış satır
    expect(k.degerlendir(kart({ kriterler: [KANIT] }), true)).toBe(k.NEDEN)
    expect(k.degerlendir(kart({ kriterler: [KANIT], rapor: { checks: [{ checkId: 'baska', status: 'passed' }] } }), true)).toBe(k.NEDEN)
    expect(k.NEDEN).toContain('.workflowName=="yeni-site-canli"')
    expect(k.NEDEN).toContain('startswith("Yayındaki sitede tarayıcı testleri")')
  })

  it('gerçek süreç: test kurulu + kanıtsız vitrin kartı → deny; test yoksa, vana ve bozuk girdide sessiz', () => {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
      DatabaseSync: new (yol: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (v: string) => void }; close: () => void }
    }
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-kapi-'))
    const db = path.join(dizin, 'k.sqlite')
    const d = new DatabaseSync(db)
    d.exec('create table kanban_boards (payload text)')
    d.prepare('insert into kanban_boards values (?)').run(JSON.stringify({ tasks: [{ id: 'abc12345', labels: ['vitrin-sayfa'], description: 'Şartname: TSR-149', notes: [{ content: 'KABUL: fark 0' }] }] }))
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

describe('INV-KANCA-VITRIN-2 · bekleyen menü listesindeki kart Done olamaz (ALT-326)', () => {
  const DOSYA = 'apps/site/e2e/bekleyen-menu.ts'
  const liste = (govde: string) => `export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {\n${govde}\n}\n`
  const LISTELI = liste("  // Markalar\n  '/tr/markalar': 'URN-202',")

  function kur(icerik: string | null, git: boolean) {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-liste-'))
    fs.mkdirSync(path.join(dizin, 'apps/site/e2e'), { recursive: true })
    if (icerik !== null) fs.writeFileSync(path.join(dizin, DOSYA), icerik)
    if (git) {
      const g = (...a: string[]) =>
        expect(spawnSync('git', ['-C', dizin, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=', ...a]).status, a.join(' ')).toBe(0)
      g('init', '-q')
      g('add', '-A')
      g('commit', '-q', '--allow-empty', '-m', 't')
      g('update-ref', 'refs/remotes/origin/master', 'HEAD')
    }
    return dizin
  }

  function kos(dizin: string, kartEk: Record<string, unknown> = {}) {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
      DatabaseSync: new (yol: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (v: string) => void }; close: () => void }
    }
    const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-db-')), 'k.sqlite')
    const d = new DatabaseSync(db)
    d.exec('create table kanban_boards (payload text)')
    d.prepare('insert into kanban_boards values (?)').run(JSON.stringify({ tasks: [{ id: 'abc12345', title: 'URN-202 · markalar', labels: [], ...kartEk }] }))
    d.close()
    const input = JSON.stringify({ tool_name: 'mcp__wrongstack-kanban__kanban_manage', tool_input: { action: 'move_task', taskId: 'abc12345', targetColumnId: 'done' } })
    const s = spawnSync('node', [KANCA], { input, encoding: 'utf8', env: { ...process.env, VENTHUB_KANBAN_DB: db, VENTHUB_VITRIN_KOK: dizin }, timeout: 20_000 })
    expect(s.status).toBe(0)
    return s.stdout ? (JSON.parse(s.stdout).hookSpecificOutput.permissionDecisionReason as string) : ''
  }

  it('listedeki kart, canlı test kurulu olmasa da durur; muaf, done ve listede olmayan kart geçer', () => {
    const dizin = kur(LISTELI, false)
    expect(kos(dizin)).toContain('URN-202')
    expect(kos(dizin, { labels: ['karar-verildi'] })).toContain('URN-202')
    expect(kos(dizin, { labels: ['kanit-muaf'] })).toBe('')
    expect(kos(dizin, { columnId: 'done' })).toBe('')
    expect(kos(dizin, { title: 'URN-212 · ana sayfa' })).toBe('')
    expect(kos(dizin, { title: 'URN-20 · kısa numara' })).toBe('')
  })

  it('liste yoksa bugünkü davranış; boş liste geçirir; okunamayan liste durdurur', () => {
    expect(kos(kur(null, false))).toBe('')
    expect(kos(kur(null, true))).toBe('')
    expect(kos(kur(liste('  // hepsi yayında'), false))).toBe('')
    for (const bozuk of ['', 'export const BASKA = 1', liste("  [URL]: 'URN-202',"), liste("  '/a': 'URN-1', '/b': 'URN-202',")]) {
      expect(kos(kur(bozuk, false)), bozuk).toContain('okunamadı')
    }
  })

  it('liste reddi eski kuralı yutmaz: listede olmayan kanıtsız vitrin kartı yine durur', () => {
    const dizin = kur(LISTELI, false)
    fs.mkdirSync(path.join(dizin, '.github/workflows'), { recursive: true })
    fs.writeFileSync(path.join(dizin, '.github/workflows/yeni-site-canli.yml'), '')
    expect(kos(dizin, { title: 'URN-212 · ana sayfa', labels: ['vitrin-sayfa'] })).toBe(k.NEDEN)
  })

  it('kaynak origin/master: çalışma kopyasında silmek kapıyı açmaz', () => {
    const dizin = kur(LISTELI, true)
    fs.rmSync(path.join(dizin, DOSYA))
    expect(kos(dizin)).toContain('URN-202')
  })
})

describe('INV-KANCA-VITRIN-3 · vitrin-sayfa kartı Done için KABUL notu + şartname bağı (ARC-424, OPS-786)', () => {
  const KABUL = 'Ölçüm: 1366+375\nKABUL: fark 0 (bilinçli farklar hariç)'
  const BAG = 'Şartname: TSR-149, satırlar: 1-40'
  const k3 = (ek: Record<string, unknown> = {}) => ({ etiketler: ['vitrin-sayfa'], aciklama: BAG, notlar: [KABUL], ...ek })

  it('KABUL notu ve şartname bağı varsa geçer; bağ açıklamada ya da notta olabilir', () => {
    expect(k.kabulReddi(k3())).toBe('')
    for (const not of ['KABUL: fark 0', 'KABUL: fark 0.', 'KABUL: fark 0, bilinçli farklar hariç', 'KABUL: fark 0 (bilinçli farklar hariç)']) expect(k.kabulReddi(k3({ notlar: [not] })), not).toBe('')
    expect(k.kabulReddi(k3({ aciklama: '', notlar: [KABUL, BAG] }))).toBe('')
    expect(k.kabulReddi(k3({ aciklama: 'Sartname: URN-251' }))).toBe('')
  })

  it('eksik parça adıyla durur: KABUL yok, bağ yok, ikisi de yok', () => {
    expect(k.kabulReddi(k3({ notlar: [] }))).toContain('"KABUL: fark 0" notu yok')
    expect(k.kabulReddi(k3({ aciklama: 'prototip döküm' }))).toContain('şartname kart bağı yok')
    const ikisi = k.kabulReddi(k3({ aciklama: '', notlar: [] }))
    expect(ikisi).toContain('notu yok')
    expect(ikisi).toContain('bağı yok')
  })

  it('sahte KABUL ve sahte bağ sayılmaz: açıklamadaki şablon, "fark 0 değil", "fark 03", satır ortası, numarasız şartname', () => {
    for (const not of ['KABUL: fark 3', 'KABUL: fark 0 değil', 'KABUL: fark 0 degil', 'KABUL: fark 03', 'kabul olmadı, KABUL: fark 0', 'fark 0', 'KABUL: fark 0.5', 'KABUL: fark 0,5', 'KABUL: fark 0-3', 'KABUL:fark 0 ama 3 satir farkli', 'KABUL: fark 0 (değil)', 'KABUL: fark 0 DEĞİL', 'KABUL: fark 0 ama farklı']) {
      expect(k.kabulReddi(k3({ notlar: [not] })), not).toContain('"KABUL: fark 0" notu yok')
    }
    // açıklamadaki KABUL metni (şablon) not sayılmaz
    expect(k.kabulReddi(k3({ aciklama: BAG + '\nKABUL: fark 0', notlar: [] }))).toContain('notu yok')
    for (const bag of ['Şartname: yok', 'Şartname: tsr-149', 'şartname var TSR-149', 'Şartname TSR-149']) {
      expect(k.kabulReddi(k3({ aciklama: bag })), bag).toContain('bağı yok')
    }
  })

  it('kapsam: yalnız vitrin-sayfa etiketi; kanit-muaf geçer, karar-verildi geçmez; done kart ve etiketsiz kart ilgilenmez', () => {
    expect(k.kabulReddi(k3({ etiketler: ['vitrin-sayfa', 'kanit-muaf'], notlar: [], aciklama: '' }))).toBe('')
    expect(k.kabulReddi(k3({ etiketler: ['vitrin-sayfa', 'karar-verildi'], notlar: [] }))).toContain('notu yok')
    expect(k.kabulReddi(k3({ kolon: 'done', notlar: [] }))).toBe('')
    // ARC-422: arşivli kart Done kolonunda durur ama teslim sayılmaz; üç vitrin kuralı da uygulanır
    expect(k.kabulReddi(k3({ kolon: 'done', durum: 'archived', notlar: [] }))).toContain('notu yok')
    expect(k.degerlendir(kart({ kolon: 'done', durum: 'archived' }), true)).toBe(k.NEDEN)
    expect(k.kabulReddi(k3({ etiketler: ['yeni-site', 'vitrin'], notlar: [], aciklama: '' }))).toBe('')
    expect(k.kabulReddi(null)).toBe('')
  })

  it('gerçek süreç: canlı kanıtı tamam ama KABUL notu yok → deny; KABUL + bağ eklenince sessiz', () => {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
      DatabaseSync: new (yol: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (v: string) => void }; close: () => void }
    }
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-kabul-'))
    fs.mkdirSync(path.join(dizin, '.github', 'workflows'), { recursive: true })
    fs.writeFileSync(path.join(dizin, '.github', 'workflows', 'yeni-site-canli.yml'), '')
    const girdi = JSON.stringify({ tool_name: 'mcp__wrongstack-kanban__kanban_manage', tool_input: { action: 'move_task', taskId: 'abc12345', targetColumnId: 'done' } })
    const kos = (kartEk: Record<string, unknown>) => {
      const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vitrin-kabul-db-')), 'k.sqlite')
      const d = new DatabaseSync(db)
      d.exec('create table kanban_boards (payload text)')
      const kart = { id: 'abc12345', title: 'URN-300 · sayfa', labels: ['vitrin-sayfa'], successCriteria: [KANIT], verificationReport: RAPOR, ...kartEk }
      d.prepare('insert into kanban_boards values (?)').run(JSON.stringify({ tasks: [kart] }))
      d.close()
      const s = spawnSync('node', [KANCA], { input: girdi, encoding: 'utf8', env: { ...process.env, VENTHUB_KANBAN_DB: db, VENTHUB_VITRIN_KOK: dizin }, timeout: 20_000 })
      expect(s.status).toBe(0)
      return s.stdout ? (JSON.parse(s.stdout).hookSpecificOutput.permissionDecisionReason as string) : ''
    }
    expect(kos({ description: 'yok', notes: [] })).toContain('OPS-786')
    expect(kos({ description: BAG, notes: [{ content: KABUL }] })).toBe('')
    fs.rmSync(dizin, { recursive: true, force: true })
  })
})
