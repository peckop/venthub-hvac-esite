/**
 * INV-KANCA-GONDERIM-1 · ARC-340: OPS'un gönderdiği iş kapanmadan (ya da 10 dk'dan yeni ölçülmeden) tur kapanamaz.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'gonderim-takip-kapisi.cjs')

type Girdi = Record<string, unknown>
const k = gerek(KANCA) as {
  gonderimBul: (g: Girdi) => { kime: string; ne: string; anahtar: string } | null
  kanca: (g: Girdi, yol: string, simdi: number) => { kod: number; hata?: string; cikti?: string }
  komut: (argv: string[], yol: string, simdi: number) => { kod: number; metin: string }
  TAZE_MS: number
  EN_COK_BLOK: number
}

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'gonderim-'))
afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
let sayac = 0
let yol = ''
beforeEach(() => {
  yol = path.join(gecici, `d${++sayac}.json`)
})

const OPS = { agent_type: 'ops-pencere' }
const T = 1_800_000_000_000
const emir = (ek: Girdi = {}) => ({
  ...OPS,
  hook_event_name: 'PostToolUse',
  tool_name: 'SendMessage',
  tool_input: { to: 'ARAÇ', message: 'OPS emri: ARC-340 kapıyı kur.' },
  ...ek,
})
const dur = (ek: Girdi = {}) => ({ ...OPS, hook_event_name: 'Stop', ...ek })
const JS = "document.execCommand('insertText', false, 'Paketi uygula. (f-135) OPS')"

describe('INV-KANCA-GONDERIM-1 · yakalama', () => {
  it('departman emri ve Design mesajı gönderim sayılır; onay mesajı, okuma betiği ve başka araç sayılmaz', () => {
    expect(k.gonderimBul(emir())?.anahtar).toBe('ARAÇ|ARC-340')
    for (const tool_name of ['mcp__claude-in-chrome__javascript_tool', 'mcp__Claude_Browser__javascript_tool']) {
      expect(k.gonderimBul({ tool_name, tool_input: { text: JS } })?.anahtar).toBe('design|f-135')
    }
    expect(
      k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__browser_batch', tool_input: { actions: [{ name: 'javascript_tool', input: { text: JS } }] } })?.kime,
    ).toBe('Design')
    expect(k.gonderimBul(emir({ tool_input: { to: 'ARAÇ', message: 'OPS: onay, uygun.' } }))).toBeNull()
    expect(k.gonderimBul(emir({ tool_input: { to: 'BLOG', message: 'OPS: Recep BLG-62 yayınını onayladı; #12 birleştir.' } }))?.anahtar).toBe('BLOG|BLG-62')
    for (const imza of ['(f-96b) OPS: Sırana al', '(f-48) Ben OPS']) {
      const text = `document.execCommand('insertText', false, '${imza}')`
      expect(k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text } })?.kime).toBe('Design')
    }
    expect(k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text: "document.body.innerText.includes('(f-135) OPS')" } })).toBeNull()
    expect(k.gonderimBul({ tool_name: 'Bash', tool_input: { command: JS } })).toBeNull()
  })
})

describe('INV-KANCA-GONDERIM-1 · Stop', () => {
  it('açık gönderim turu tutar; taze ölçüm 10 dk geçirir, kapatma kalıcı geçirir', () => {
    expect(k.kanca(emir(), yol, T).cikti).toContain('g1')
    const r = k.kanca(dur(), yol, T + 1000)
    expect(r.kod).toBe(2)
    expect(r.hata).toContain('açık gönderim g1')
    expect(k.komut(['sur', 'g1', 'x'], yol, T).kod).toBe(1)
    expect(k.komut(['sur', 'g1', 'Araç kartı açtı, PR bekleniyor'], yol, T + 2000).metin).toContain('sürüyor:')
    expect(k.kanca(dur(), yol, T + 3000).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + 2000 + k.TAZE_MS).kod).toBe(2)
    expect(k.komut(['kapat', 'g1', 'PR birleşti, sonuç okundu'], yol, T + k.TAZE_MS * 2).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + k.TAZE_MS * 3).kod).toBe(0)
  })

  it('aynı kart için ikinci mesaj yeni satır açmaz ama eski ölçümü düşürür', () => {
    k.kanca(emir(), yol, T)
    k.komut(['sur', 'g1', 'Araç kartı açtı, sürüyor'], yol, T)
    expect(k.kanca(emir(), yol, T + 1000).cikti).toContain('g1')
    expect(k.kanca(dur(), yol, T + 2000).kod).toBe(2)
  })

  it('döngü koruması: bir turda en çok EN_COK_BLOK blok, yeni turda sayaç sıfırlanır', () => {
    k.kanca(emir(), yol, T)
    expect(k.kanca(dur(), yol, T).kod).toBe(2)
    for (let i = 1; i < k.EN_COK_BLOK; i++) expect(k.kanca(dur({ stop_hook_active: true }), yol, T).kod).toBe(2)
    const son = k.kanca(dur({ stop_hook_active: true }), yol, T)
    expect(son.kod).toBe(0)
    expect(son.hata).toContain('HALA acik')
    expect(k.kanca(dur(), yol, T).kod).toBe(2)
  })

  it('önceki turun blok sayacı yeni gönderimi geçirmez', () => {
    k.kanca(emir(), yol, T)
    for (let i = 0; i < k.EN_COK_BLOK; i++) k.kanca(dur({ stop_hook_active: i > 0 }), yol, T)
    k.komut(['kapat', 'g1', 'sonuç okundu, kapandı'], yol, T)
    k.kanca(emir({ tool_input: { to: 'BLOG', message: 'OPS emri: BLG-1 yaz.' } }), yol, T)
    expect(k.kanca(dur({ stop_hook_active: true }), yol, T).kod).toBe(2)
  })

  it('sabotaj: OPS olmayan pencere ve OPS alt ajanı ne satır açar ne tutulur', () => {
    for (const kim of [{ agent_type: 'arac-pencere' }, { agent_type: 'ops-pencere', agent_id: 'a1' }]) {
      k.kanca(emir(kim), yol, T)
      expect(fs.existsSync(yol)).toBe(false)
      k.kanca(emir(), yol, T)
      expect(k.kanca(dur(kim), yol, T).kod).toBe(0)
      fs.rmSync(yol)
    }
  })

  it('bozuk defter üstüne yazılmaz: hata fırlar (süreç fail-open olur)', () => {
    fs.writeFileSync(yol, '{bozuk')
    expect(() => k.kanca(dur(), yol, T)).toThrow()
    expect(fs.readFileSync(yol, 'utf8')).toBe('{bozuk')
  })
})

describe('INV-KANCA-GONDERIM-2 · compact/resume dönüşü (ARC-341)', () => {
  const acilis = (ek: Girdi = {}) => ({ ...OPS, hook_event_name: 'SessionStart', source: 'compact', ...ek })

  it('açık satırların TAMAMI ve gözcü satırı basılır; kapalı satır, açılış (startup) ve başka pencere sessiz', () => {
    expect(k.kanca(acilis(), yol, T).cikti).toBeUndefined()
    for (let i = 1; i <= 8; i++) k.komut(['ac', 'ARAÇ', `is numarasi ${i}`], yol, T)
    k.komut(['kapat', 'g1', 'sonuç okundu, kapandı'], yol, T)
    const m = k.kanca(acilis(), yol, T).cikti as string
    expect(m).toContain('AÇIK GÖNDERİMLER (7)')
    for (let i = 2; i <= 8; i++) expect(m).toContain(`is numarasi ${i}`)
    expect(m).not.toContain('is numarasi 1\n')
    expect(m).toContain('GÖZCÜ')
    expect(k.kanca(acilis({ source: 'resume' }), yol, T).cikti).toBeDefined()
    expect(k.kanca(acilis({ source: 'startup' }), yol, T).cikti).toBeUndefined()
    expect(k.kanca(acilis({ agent_type: 'arac-pencere' }), yol, T).cikti).toBeUndefined()
  })

  it('çıktı sınırı aşılırsa kalan sayı söylenir (sessiz kırpma yok)', () => {
    for (let i = 1; i <= 120; i++) k.komut(['ac', 'ARAÇ', `uzun is ${i} ${'a'.repeat(80)}`], yol, T)
    const m = k.kanca(acilis(), yol, T).cikti as string
    expect(m.length).toBeLessThan(10_000)
    expect(m).toMatch(/\+\d+ satır sığmadı/)
    expect(m).toContain('GÖZCÜ')
  })
})

describe('INV-KANCA-GONDERIM-1 · gerçek süreç ve kayıt', () => {
  const surec = (girdi: Girdi, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [KANCA], { input: JSON.stringify(girdi), encoding: 'utf8', env: { ...process.env, VENTHUB_BOARD_DIR: pano, ...env } })
  let pano = ''

  it('süreç: PostToolUse satır açar, Stop çıkış 2 verir; vana aynı girdide 0 verir; bozuk defter görünür uyarı', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    expect(surec(emir()).stdout).toContain('GÖNDERİM DEFTERİ')
    const r = surec(dur())
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('KIRMIZI')
    expect(surec(dur(), { VENTHUB_GONDERIM_KAPISI_KAPAT: '1' }).status).toBe(0)
    fs.writeFileSync(path.join(pano, 'ops-acik-gonderimler.json'), '{bozuk')
    const b = surec(dur())
    expect(b.status).toBe(0)
    expect(JSON.parse(b.stdout).systemMessage).toContain('karisilmadi')
  })

  it('süreç: SessionStart çıktısı SessionStart olayı adıyla döner (başka adla bağlama girmez)', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    surec(emir())
    const r = surec({ ...OPS, hook_event_name: 'SessionStart', source: 'compact' })
    expect(JSON.parse(r.stdout).hookSpecificOutput.hookEventName).toBe('SessionStart')
  })

  it('süreç: başka yazar kilidi tutarken defterin üstüne yazılmaz (paralel gönderim satır ezmesin)', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    fs.writeFileSync(path.join(pano, 'ops-acik-gonderimler.json.kilit'), '')
    const r = surec(emir())
    expect(r.stdout).toContain('kilidi alınamadı')
    expect(fs.existsSync(path.join(pano, 'ops-acik-gonderimler.json'))).toBe(false)
  })

  it('süreç: bozuk girdi turu tutmaz ve sessiz kalmaz', () => {
    const r = spawnSync(process.execPath, [KANCA], { input: '{bozuk', encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stderr).toContain('karisilmadi')
  })

  it('settings.json: Stop ve PostToolUse kaydı var', () => {
    const h = JSON.parse(fs.readFileSync(path.join(KOK, '.claude', 'settings.json'), 'utf8')).hooks
    type Kayit = { matcher: string; hooks: { command: string }[] }
    const matcher = (olay: string) => (h[olay] as Kayit[]).find((m) => m.hooks.some((x) => x.command.includes('gonderim-takip-kapisi.cjs')))?.matcher
    expect(matcher('Stop')).toBe('*')
    expect(matcher('SessionStart')).toBe('*')
    expect(matcher('PostToolUse')).toBe(
      'SendMessage|mcp__claude-in-chrome__javascript_tool|mcp__claude-in-chrome__browser_batch|mcp__Claude_Browser__javascript_tool|mcp__Claude_Browser__browser_batch',
    )
  })
})
