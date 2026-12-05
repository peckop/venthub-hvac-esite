/**
 * INV-KANCA-GONDERIM-1 · ARC-340: OPS'un gönderdiği iş kapanmadan (ya da 10 dk'dan yeni ölçülmeden) tur kapanamaz.
 */
import { execFileSync, spawnSync } from 'node:child_process'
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

describe('INV-KANCA-GONDERIM-1 · gerçek süreç ve kayıt', () => {
  it('süreç: bozuk girdi turu tutmaz ve sessiz kalmaz; vana kapatır', () => {
    const r = spawnSync(process.execPath, [KANCA], { input: '{bozuk', encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stderr).toContain('karisilmadi')
    expect(() => execFileSync(process.execPath, [KANCA], { input: '{bozuk', env: { ...process.env, VENTHUB_GONDERIM_KAPISI_KAPAT: '1' } })).not.toThrow()
  })

  it('settings.json: Stop ve PostToolUse kaydı var', () => {
    const h = JSON.parse(fs.readFileSync(path.join(KOK, '.claude', 'settings.json'), 'utf8')).hooks
    const kayitli = (olay: string) => JSON.stringify(h[olay]).includes('gonderim-takip-kapisi.cjs')
    expect(kayitli('Stop')).toBe(true)
    expect(kayitli('PostToolUse')).toBe(true)
  })
})
