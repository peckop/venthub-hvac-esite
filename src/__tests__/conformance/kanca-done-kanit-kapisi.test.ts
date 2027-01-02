/**
 * INV-KANCA-DONE-KANIT-1 — kart Done'a taşınırken (kanban move_task / transition_task) kartın son verify_completion
 * raporu `passed` değilse kanca DENY verir; okunamayan kart, zaten Done kart, muaf etiket ve muaf pano geçer (ARC-150).
 *
 * Kanca: .claude/hooks/done-kanit-kapisi.cjs · kural: araç Done kapısını yalnız yönetilen panoda zorlar
 * (docs/audits/skill-yonetilen-pano-deneyi-2026-10-01.md), bu kanca aynı kuralı her panoda uygular.
 * Regresyon: 16 Ekim ölçümü, OPS panosunda Done kartların 10/68'i verify passed raporu taşıyordu.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'done-kanit-kapisi.cjs')

interface Kart {
  pano?: string
  kolon?: string
  durum?: string
  verdict?: string | null
  etiketler?: string[]
}
interface Kanca {
  doneIstegiMi: (girdi: Record<string, unknown>) => boolean
  grafDoneMu: (girdi: Record<string, unknown>) => boolean
  yeniDoneMu: (girdi: Record<string, unknown>) => boolean
  karar: (kart: Kart | null) => { izin: boolean; sebep: string }
  redMetni: (sebep: string) => string
  veritabaniYolu: (ortam?: Record<string, string | undefined>, cwd?: string) => string
}
const k = gerek(KANCA) as Kanca

const ARAC = 'mcp__wrongstack-kanban__kanban_manage'
const istek = (o: Record<string, unknown>) => ({ tool_name: ARAC, tool_input: { action: 'move_task', taskId: 'kart-1', ...o } })

describe('INV-KANCA-DONE-KANIT-1 · Done isteği tanıma', () => {
  it('move_task columnId=done, targetColumnId=done ve transition_task lifecycleStage=done Done isteğidir', () => {
    expect(k.doneIstegiMi(istek({ columnId: 'done' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ targetColumnId: 'Done' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'transition_task', lifecycleStage: 'done' }))).toBe(true)
  })

  it('ARC-422: update_task status=completed / columnId=done / lifecycleStage=done da Done isteğidir (DENEME panosunda kapı bunları görmüyordu)', () => {
    expect(k.doneIstegiMi(istek({ action: 'update_task', status: 'completed' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'update_task', status: ' Completed ' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'update_task', columnId: 'done' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'update_task', lifecycleStage: 'done' }))).toBe(true)
  })

  it('ARC-422: sync_task_graph / create_from_graph tamamlanmış düğümle Done kart üretir; bekleyen düğüm, includeCompletedTasks:false ve bozuk girdi üretmez', () => {
    const graf = (dugumler: unknown, o: Record<string, unknown> = {}) => ({
      tool_name: ARAC,
      tool_input: { action: 'sync_task_graph', boardId: 'p1', taskGraph: { id: 'g', nodes: dugumler }, ...o },
    })
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'completed' }]))).toBe(true)
    expect(k.grafDoneMu(graf([['a', { status: 'completed' }]]))).toBe(true) // [id, düğüm] çifti biçimi
    expect(k.grafDoneMu(graf({ a: { status: 'Completed' } }))).toBe(true) // nesne biçimi
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'completed' }], { action: 'create_from_graph' }))).toBe(true)
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'pending' }, { id: 'b', status: 'in_progress' }]))).toBe(false)
    // karışık dizi (en yaygın gerçek girdi): tek tamamlanmış düğüm yeter, hepsi gerekmez (.some → .every mutantını yakalar)
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'pending' }, { id: 'b', status: ' completed ' }, { id: 'c', status: 'in_progress' }]))).toBe(true)
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'completed' }], { includeCompletedTasks: false }))).toBe(false)
    expect(k.grafDoneMu(graf(null))).toBe(false)
    expect(k.grafDoneMu({ tool_name: ARAC, tool_input: { action: 'sync_task_graph' } })).toBe(false)
    expect(k.grafDoneMu({ tool_name: ARAC, tool_input: { action: 'import_session_tasks' } })).toBe(false) // girdide düğüm yok: kapsam dışı
    expect(k.grafDoneMu(graf([{ id: 'a', status: 'completed' }], { action: 'update_check' }))).toBe(false) // kanıt durumu, Done üretmez
    expect(k.grafDoneMu(null as unknown as Record<string, unknown>)).toBe(false)
  })

  it('ARC-422: add_task Done kolonunda ya da completed durumda yeni kart açıyorsa reddedilir; normal add_task geçer; copy_task targetColumnId=done Done isteğidir', () => {
    const ekle = (o: Record<string, unknown>) => ({ tool_name: ARAC, tool_input: { action: 'add_task', boardId: 'p1', title: 'x', ...o } })
    expect(k.yeniDoneMu(ekle({ columnId: 'done' }))).toBe(true) // DENEME panosunda ölçüldü: kart Done doğdu
    expect(k.yeniDoneMu(ekle({ status: 'completed' }))).toBe(true)
    expect(k.yeniDoneMu(ekle({ lifecycleStage: 'Done' }))).toBe(true)
    expect(k.yeniDoneMu(ekle({}))).toBe(false)
    expect(k.yeniDoneMu(ekle({ columnId: 'backlog' }))).toBe(false)
    for (const onek of ['d', 'do', 'don', ' Done ']) expect(k.yeniDoneMu(ekle({ columnId: onek }))).toBe(true) // araç benzersiz kolon önekini çözer
    expect(k.yeniDoneMu(ekle({ columnId: 'dx' }))).toBe(false)
    expect(k.yeniDoneMu(ekle({ columnId: '' }))).toBe(false)
    for (const eylem of ['split_task', 'merge_tasks']) expect(k.yeniDoneMu(ekle({ action: eylem, targetColumnId: 'done' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'transfer_task', targetColumnId: 'done', targetBoardId: 'p2' }))).toBe(true)
    // arşivleme (mükerrer kart kapatma) departmanların meşru işi ve tamamlandı iddiası değil: kapıya takılmaz (bilinçli)
    expect(k.doneIstegiMi(istek({ action: 'update_task', status: 'archived' }))).toBe(false)
    expect(k.doneIstegiMi(istek({ action: 'move_task', columnId: 'do' }))).toBe(true)
    expect(k.yeniDoneMu({ tool_name: ARAC, tool_input: { action: 'update_task', columnId: 'done' } })).toBe(false)
    expect(k.yeniDoneMu(null as unknown as Record<string, unknown>)).toBe(false)
    expect(k.doneIstegiMi(istek({ action: 'copy_task', targetColumnId: 'done', targetBoardId: 'p2' }))).toBe(true)
    expect(k.doneIstegiMi(istek({ action: 'copy_task', targetColumnId: 'backlog', targetBoardId: 'p2' }))).toBe(false)
  })

  it('başka kolon, başka eylem, başka araç ve kartsız çağrı Done isteği değildir', () => {
    expect(k.doneIstegiMi(istek({ columnId: 'review' }))).toBe(false)
    expect(k.doneIstegiMi(istek({ action: 'update_task', columnId: 'review' }))).toBe(false)
    expect(k.doneIstegiMi(istek({ action: 'update_task', status: 'pending' }))).toBe(false)
    expect(k.doneIstegiMi(istek({ action: 'update_check', columnId: 'done' }))).toBe(false)
    expect(k.doneIstegiMi({ tool_name: 'Bash', tool_input: { action: 'move_task', taskId: 'x', columnId: 'done' } })).toBe(false)
    expect(k.doneIstegiMi(istek({ columnId: 'done', taskId: '' }))).toBe(false)
    expect(k.doneIstegiMi(null as unknown as Record<string, unknown>)).toBe(false)
  })
})

describe('INV-KANCA-DONE-KANIT-1 · karar', () => {
  it('verify raporu yoksa ya da passed değilse REDDEDER', () => {
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'review', verdict: null, etiketler: [] })).toEqual({ izin: false, sebep: 'verify-yok' })
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'review', verdict: 'failed', etiketler: [] })).toEqual({ izin: false, sebep: 'verify-failed' })
  })

  it('verify passed geçer', () => {
    expect(k.karar({ pano: 'VentHub ARAÇ', kolon: 'review', verdict: 'passed', etiketler: ['ARAC'] }).izin).toBe(true)
  })

  it('fail-open: okunamayan kart, zaten Done kart, muaf etiket ve muaf pano geçer', () => {
    expect(k.karar(null).izin).toBe(true)
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'done', verdict: null, etiketler: [] }).izin).toBe(true)
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'review', verdict: null, etiketler: ['kanit-muaf'] }).izin).toBe(true)
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'review', verdict: null, etiketler: ['Karar-Verildi'] }).izin).toBe(true)
    expect(k.karar({ pano: 'Linear Bekleyenler (taşınan, karar 215)', kolon: 'review', verdict: null, etiketler: [] }).izin).toBe(true)
  })

  it('red metni sebebi ve çalışan yolu söyler (add_check, verify_completion, kanit-muaf)', () => {
    const m = k.redMetni('verify-yok')
    expect(m).toMatch(/verify_completion raporu yok/)
    expect(m).toMatch(/add_check/)
    expect(m).toMatch(/kanit-muaf/)
    expect(k.redMetni('verify-failed')).toMatch(/"failed"/)
  })
})

describe('INV-KANCA-DONE-KANIT-1 · gerçek veritabanıyla uçtan uca', () => {
  let dizin = ''
  let dbYolu = ''

  beforeAll(() => {
    dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'done-kapisi-'))
    dbYolu = path.join(dizin, '_kanban.sqlite')
    const { DatabaseSync } = gerek('node:sqlite') as {
      DatabaseSync: new (p: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (...a: unknown[]) => void }; close: () => void }
    }
    const db = new DatabaseSync(dbYolu)
    db.exec('create table kanban_boards (id text primary key, payload text, revision integer, updated_at text)')
    const pano = (id: string, baslik: string, kartlar: unknown[]) =>
      db.prepare('insert into kanban_boards values (?,?,?,?)').run(id, JSON.stringify({ id, title: baslik, tasks: kartlar }), 1, '2026-10-16')
    pano('p1', 'VentHub TEST', [
      { id: 'kanitsiz', columnId: 'review', labels: [] },
      { id: 'kirmizi', columnId: 'review', labels: [], verificationReport: { verdict: 'failed' } },
      { id: 'yesil', columnId: 'review', labels: [], verificationReport: { verdict: 'passed' } },
      { id: 'muaf', columnId: 'review', labels: ['kanit-muaf'] },
      { id: 'bitmis-kopya', columnId: 'done', labels: [], verificationReport: { verdict: 'passed' } },
      { id: 'arsivli', columnId: 'done', status: 'archived', labels: [] }, // mükerrer kart: Done kolonunda, raporsuz
      { id: 'f96610b5-501b-4634-b709-cd15a501f6b0', columnId: 'review', labels: [], verificationReport: { verdict: 'needs_human' } },
      { id: 'abc123aa-0000-4000-8000-000000000001', columnId: 'review', labels: [], verificationReport: { verdict: 'failed' } },
      { id: 'abc123aa-0000-4000-8000-000000000002', columnId: 'review', labels: [], verificationReport: { verdict: 'passed' } },
      // tam eşleşme önceliği: 'zz-ayni' hem kendi kimliği hem 'zz-ayni-uzun'un öneki
      { id: 'zz-ayni', columnId: 'review', labels: [], verificationReport: { verdict: 'failed' } },
      { id: 'zz-ayni-uzun', columnId: 'review', labels: [], verificationReport: { verdict: 'passed' } },
    ])
    db.close()
  })

  afterAll(() => {
    fs.rmSync(dizin, { recursive: true, force: true })
  })

  const calistir = (girdi: unknown, ortam: Record<string, string> = {}) =>
    spawnSync(process.execPath, [KANCA], {
      input: JSON.stringify(girdi),
      encoding: 'utf8',
      env: { ...process.env, VENTHUB_KANBAN_DB: dbYolu, VENTHUB_BOARD_DIR: path.join(dizin, 'pano'), ...ortam },
    })

  it('kanıtsız kart Done isteğinde DENY çıktısı verir, çıkış kodu 0', () => {
    const r = calistir(istek({ taskId: 'kanitsiz', columnId: 'done' }))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout)
    expect(c.hookSpecificOutput.hookEventName).toBe('PreToolUse')
    expect(c.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/verify_completion raporu yok/)
  })

  it('ARC-422 uçtan uca: update_task status=completed ve columnId=done kanıtsız kartı reddeder, passed/muaf kart geçer', () => {
    for (const ek of [{ status: 'completed' }, { columnId: 'done' }]) {
      const r = calistir(istek({ action: 'update_task', taskId: 'kanitsiz', ...ek }))
      expect(r.status).toBe(0)
      expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe('deny')
      expect(calistir(istek({ action: 'update_task', taskId: 'yesil', ...ek })).stdout.trim()).toBe('')
      expect(calistir(istek({ action: 'update_task', taskId: 'muaf', ...ek })).stdout.trim()).toBe('')
    }
    expect(calistir(istek({ action: 'update_task', taskId: 'kanitsiz', title: 'yeni başlık' })).stdout.trim()).toBe('') // Done isteği değil
  })

  it('ARC-422 uçtan uca: tamamlanmış düğümlü sync_task_graph reddedilir, bekleyen düğümlü geçer, vana kapatır', () => {
    const graf = (status: string) => ({ tool_name: ARAC, tool_input: { action: 'sync_task_graph', boardId: 'p1', taskGraph: { id: 'g', nodes: [{ id: 'a', status }] } } })
    const r = calistir(graf('completed'))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout)
    expect(c.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/ARC-422/)
    expect(calistir(graf('pending')).stdout.trim()).toBe('')
    expect(calistir(graf('completed'), { VENTHUB_DONE_KAPISI_KAPALI: '1' }).stdout.trim()).toBe('')
  })

  it('ARC-422 uçtan uca: add_task columnId=done reddedilir, backlog kartı geçer; copy_task kanıtsız kaynağı Done kolonuna kopyalayamaz', () => {
    const ekle = (o: Record<string, unknown>) => ({ tool_name: ARAC, tool_input: { action: 'add_task', boardId: 'p1', title: 'x', ...o } })
    expect(JSON.parse(calistir(ekle({ columnId: 'done' })).stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    expect(calistir(ekle({ columnId: 'backlog' })).stdout.trim()).toBe('')
    const kop = (taskId: string) => istek({ action: 'copy_task', taskId, targetBoardId: 'p2', targetColumnId: 'done' })
    expect(JSON.parse(calistir(kop('kanitsiz')).stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    // kopya yeni kart sayılır: kaynağın passed raporuna güvenilmez → passed kaynak da reddedilir; yalnız muaf etiket geçer
    expect(JSON.parse(calistir(kop('yesil')).stdout).hookSpecificOutput.permissionDecisionReason).toMatch(/kopya YENİ kart sayılır/)
    expect(calistir(kop('muaf')).stdout.trim()).toBe('')
    // hedef kolon verilmeden kopya KAYNAĞIN kolonuna düşer: Done kaynak (karar için kopya kuralı) reddedilir, Done olmayan kaynak geçer
    const kaynaksiz = (taskId: string) => istek({ action: 'copy_task', taskId, targetBoardId: 'p2' })
    expect(JSON.parse(calistir(kaynaksiz('bitmis-kopya')).stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    expect(calistir(kaynaksiz('kanitsiz')).stdout.trim()).toBe('')
    // hedef kolon Done olmayan açık hedefle Done kaynak geçer (targetColumnId kontrolü)
    expect(calistir(istek({ action: 'copy_task', taskId: 'bitmis-kopya', targetBoardId: 'p2', targetColumnId: 'backlog' })).stdout.trim()).toBe('')
  })

  it('ARC-422 uçtan uca: transfer_task targetColumnId=done, önekli kolon (do) ve update_task status=archived kanıtsız kartı reddeder; split/merge Done doğuramaz', () => {
    const r = (o: Record<string, unknown>) => JSON.parse(calistir(istek({ taskId: 'kanitsiz', ...o })).stdout || '{"hookSpecificOutput":{}}').hookSpecificOutput.permissionDecision
    expect(r({ action: 'transfer_task', targetBoardId: 'p1', targetColumnId: 'done' })).toBe('deny')
    expect(r({ action: 'move_task', targetColumnId: 'do' })).toBe('deny') // araç benzersiz kolon önekini çözer
    expect(r({ action: 'update_task', status: 'archived' })).toBeUndefined() // mükerrer kart kapatma: kapı durdurmaz (OPS 22 Aralık)
    expect(JSON.parse(calistir(istek({ action: 'copy_task', taskId: 'kanitsiz', targetBoardId: 'p2', targetColumnId: 'done' })).stdout).hookSpecificOutput.permissionDecisionReason).toMatch(/status=archived kullan \(kapıya takılmaz\)/) // ret metni izinli yolu söyler
    // arşivli kart Done kolonunda durur: 'zaten-done' muafiyeti arşivi completed'a çevirmenin kapısı olamaz
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'done', durum: 'archived', verdict: null, etiketler: [] } as Kart)).toEqual({ izin: false, sebep: 'verify-yok' })
    expect(k.karar({ pano: 'VentHub OPS', kolon: 'done', durum: 'completed', verdict: null, etiketler: [] } as Kart).izin).toBe(true)
    expect(r({ action: 'update_task', taskId: 'arsivli', status: 'completed' })).toBe('deny')
    expect(r({ action: 'update_task', taskId: 'arsivli', status: 'archived' })).toBeUndefined() // arşivlemenin kendisi serbest
    const yeni = (o: Record<string, unknown>) => JSON.parse(calistir({ tool_name: ARAC, tool_input: { boardId: 'p1', ...o } }).stdout || '{"hookSpecificOutput":{}}').hookSpecificOutput.permissionDecision
    expect(yeni({ action: 'split_task', taskId: 'kanitsiz', columnId: 'done', childTitles: ['a'] })).toBe('deny')
    expect(yeni({ action: 'merge_tasks', targetColumnId: 'don', taskIds: ['a', 'b'] })).toBe('deny')
    expect(yeni({ action: 'merge_tasks', taskIds: ['a', 'b'] })).toBeUndefined()
  })

  it('kırmızı raporlu kart de reddedilir', () => {
    const c = JSON.parse(calistir(istek({ taskId: 'kirmizi', columnId: 'done' })).stdout)
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/"failed"/)
  })

  it('passed raporlu kart, muaf kart, bilinmeyen kart ve Done olmayan taşıma sessiz geçer', () => {
    for (const girdi of [
      istek({ taskId: 'yesil', columnId: 'done' }),
      istek({ taskId: 'muaf', columnId: 'done' }),
      istek({ taskId: 'yok-boyle-kart', columnId: 'done' }),
      istek({ taskId: 'kanitsiz', columnId: 'review' }),
    ]) {
      const r = calistir(girdi)
      expect(r.status).toBe(0)
      expect(r.stdout.trim()).toBe('')
    }
  })

  it('ARC-255: 8 haneli kısa kimlikle Done isteği de kapıdan geçer (needs_human kart reddedilir)', () => {
    const r = calistir(istek({ taskId: 'f96610b5', columnId: 'done' }))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout)
    expect(c.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/"needs_human"/)
  })

  it('ARC-255: önek belirsizse (iki kart) kapı karışmaz (araç "Ambiguous" der); 5 karakterlik tek eşleşen önek de yakalanır', () => {
    expect(calistir(istek({ taskId: 'abc123aa', columnId: 'done' })).stdout.trim()).toBe('') // iki kart eşleşir
    const c = JSON.parse(calistir(istek({ taskId: 'f9661', columnId: 'done' })).stdout) // araç uzunluk sınırı koymaz
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/"needs_human"/)
  })

  it('ARC-255: tam eşleşme önek eşleşmesinden önce gelir (zz-ayni kırmızı, zz-ayni-uzun yeşil)', () => {
    const c = JSON.parse(calistir(istek({ taskId: 'zz-ayni', columnId: 'done' })).stdout)
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/"failed"/)
    expect(calistir(istek({ taskId: 'zz-ayni-uzun', columnId: 'done' })).stdout.trim()).toBe('')
  })

  it('ARC-255 günlük: her Done isteği pano dizinindeki done-kapisi.log\'a tek satır yazar (kimlik biçimi, sebep, izin/RED)', () => {
    const log = path.join(dizin, 'pano', 'done-kapisi.log')
    fs.rmSync(log, { force: true })
    calistir(istek({ taskId: 'f96610b5', columnId: 'done' })) // önek, needs_human → RED
    calistir(istek({ taskId: 'abc123aa-0000-4000-8000-000000000002', columnId: 'done' })) // tam, passed → izin
    calistir(istek({ taskId: 'kanitsiz', columnId: 'review' })) // Done değil → günlüğe girmez
    const satirlar = fs.readFileSync(log, 'utf8').trim().split('\n').map((s) => s.split('\t'))
    expect(satirlar).toHaveLength(2)
    expect(satirlar[0]?.slice(1)).toEqual(['8', 'önek', 'f96610b5', 'verify-needs_human', 'RED'])
    expect(satirlar[1]?.slice(1)).toEqual(['36', 'tam', 'abc123aa', 'verify-passed', 'izin'])
  })

  it('ARC-255 günlük: kimlikteki sekme/satır sonu günlüğü bozmaz (sahte sütun ya da satır oluşmaz)', () => {
    const log = path.join(dizin, 'pano', 'done-kapisi.log')
    fs.rmSync(log, { force: true })
    calistir(istek({ taskId: 'a\tb\nFAKE\tx\ty', columnId: 'done' }))
    const satirlar = fs.readFileSync(log, 'utf8').trim().split('\n')
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]?.split('\t')).toHaveLength(6)
    expect(satirlar[0]).toContain('a?b?FAKE')
  })

  it('ARC-255 günlük: yazılamayan dizin kapı kararını bozmaz (fail-open) ve vana günlüğe de yazmaz', () => {
    fs.writeFileSync(path.join(dizin, '_dosya_var.txt'), 'x') // dizin yerine dosya: mkdir/append başarısız olur
    const r = calistir(istek({ taskId: 'kanitsiz', columnId: 'done' }), { VENTHUB_BOARD_DIR: path.join(dizin, '_dosya_var.txt', 'alt') })
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    const log = path.join(dizin, 'pano', 'done-kapisi.log')
    const once = fs.readFileSync(log, 'utf8')
    calistir(istek({ taskId: 'kanitsiz', columnId: 'done' }), { VENTHUB_DONE_KAPISI_KAPALI: '1' })
    expect(fs.readFileSync(log, 'utf8')).toBe(once)
  })

  it('ARC-255: tam kimlik hâlâ tam eşleşmeyle okunur', () => {
    const c = JSON.parse(calistir(istek({ taskId: 'abc123aa-0000-4000-8000-000000000001', columnId: 'done' })).stdout)
    expect(c.hookSpecificOutput.permissionDecisionReason).toMatch(/"failed"/)
    expect(calistir(istek({ taskId: 'abc123aa-0000-4000-8000-000000000002', columnId: 'done' })).stdout.trim()).toBe('')
  })

  it('vana: VENTHUB_DONE_KAPISI_KAPALI=1 kapıyı kapatır', () => {
    const r = calistir(istek({ taskId: 'kanitsiz', columnId: 'done' }), { VENTHUB_DONE_KAPISI_KAPALI: '1' })
    expect(r.stdout.trim()).toBe('')
  })

  it('fail-open: veritabanı yoksa ya da stdin bozuksa sessiz geçer, çıkış 0', () => {
    const yok = calistir(istek({ taskId: 'kanitsiz', columnId: 'done' }), { VENTHUB_KANBAN_DB: path.join(dizin, 'yok.sqlite') })
    expect(yok.status).toBe(0)
    expect(yok.stdout.trim()).toBe('')
    const bozuk = spawnSync(process.execPath, [KANCA], { input: '{bozuk', encoding: 'utf8', env: { ...process.env, VENTHUB_KANBAN_DB: dbYolu } })
    expect(bozuk.status).toBe(0)
    expect(bozuk.stdout.trim()).toBe('')
  })

  it('veritabaniYolu: ortam ezmesi kazanır; ezme yoksa .wrongstack/kanbans/_kanban.sqlite ile biter', () => {
    expect(k.veritabaniYolu({ VENTHUB_KANBAN_DB: 'ozel.sqlite' })).toBe('ozel.sqlite')
    expect(k.veritabaniYolu({}, KOK).replace(/\\/g, '/')).toMatch(/\.wrongstack\/kanbans\/_kanban\.sqlite$/)
  })
})
