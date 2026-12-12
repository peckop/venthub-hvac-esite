import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-RECEP-BEKLENTI-1..4 · `recep-beklenti-uyarisi` kancası (ARC-166).
 *
 * Recep 16 Ekim: "hem benden bir şey beklenmiyor yazıyorsunuz hem beklenen iş var". Kanca Stop'ta ölçer
 * (geri ÇEVİRMEZ: OPS 7 Kasım, exit 2 cevabı iki kez gösterir) ve bir sonraki kullanıcı turunda uyarıyı verir.
 * Kanban sahte betikle (`RECEP_BEKLENTI_KANBAN`), durum klasörü geçici dizinle (`RECEP_BEKLENTI_DURUM_DIZINI`) verilir.
 */

const KANCA = path.resolve(__dirname, '../../../.claude/hooks/recep-beklenti-uyarisi.cjs')
const require_ = createRequire(import.meta.url)

interface Sonuc {
  cakisma: boolean
  kartlar: string[]
  tablo: string[]
  olculemedi?: string
}
interface Kanca {
  sendenYokMu: (m: string) => boolean
  onayindaSatirlari: (m: string) => string[]
  degerlendir: (m: string, kaynak: () => { kartlar?: string[]; olculemedi?: string }) => Sonuc
  acikBeklentiKartlari: (rol: string) => { kartlar?: string[]; olculemedi?: string }
}

let tmp = ''
let sahteKanban = ''
let durum = ''

function kanbanYaz(govde: unknown) {
  fs.writeFileSync(sahteKanban, `process.stdout.write(${JSON.stringify(JSON.stringify(govde))} + '\\n')\n`, 'utf8')
}
function gorev(baslik: string, pano: string, ek: Record<string, unknown> = {}) {
  return { board: { id: 'b', title: pano }, task: { id: 'k-' + baslik, title: baslik, status: 'ready', columnId: 'todo', ...ek } }
}
function transkript(metin: string) {
  const yol = path.join(tmp, 'tur.jsonl')
  const satirlar = [
    { type: 'user', uuid: 'u1', timestamp: '2026-12-12T00:00:00Z', message: { role: 'user', content: 'devam' } },
    { type: 'assistant', uuid: 'a1', message: { role: 'assistant', content: [{ type: 'text', text: metin }] } },
  ]
  fs.writeFileSync(yol, satirlar.map((s) => JSON.stringify(s)).join('\n') + '\n', 'utf8')
  return yol
}
function kos(girdi: Record<string, unknown>) {
  return spawnSync(process.execPath, [KANCA], {
    input: JSON.stringify(girdi),
    encoding: 'utf8',
    env: { ...process.env, RECEP_BEKLENTI_KANBAN: sahteKanban, RECEP_BEKLENTI_DURUM_DIZINI: durum, VENTHUB_RECEP_BEKLENTI_KAPAT: '' },
  })
}
const uyariDosyalari = () => (fs.existsSync(durum) ? fs.readdirSync(durum) : [])

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recep-beklenti-'))
  sahteKanban = path.join(tmp, 'kanban.cjs')
  durum = path.join(tmp, 'durum')
  process.env.RECEP_BEKLENTI_KANBAN = sahteKanban
})
afterAll(() => {
  delete process.env.RECEP_BEKLENTI_KANBAN
  fs.rmSync(tmp, { recursive: true, force: true })
})

const SENDEN_YOK = 'Bu turda bitti. Senden bir şey istemiyor.'
const kanca: Kanca = require_(KANCA)

describe('INV-RECEP-BEKLENTI-1: "senden bir şey istemiyor" kalıbı', () => {
  it.each([
    'Senden bir şey istemiyor.',
    'Senden bir şey beklemiyorum.',
    'Senden bir şey beklenmiyor.',
    'senden şu an bir şey istenmiyor',
    'Senden hiçbir şey istemiyor',
  ])('yakalar: %s', (m) => expect(kanca.sendenYokMu(m)).toBe(true))

  it.each(['Senden bir şey istiyorum: onay ver.', 'Senden onay bekliyorum.', 'Senden bir şey isteniyor: onay ver.', 'Kural: «senden bir şey istemiyor» yazılmaz.', '`senden bir şey istemiyor`'])(
    'yakalamaz: %s',
    (m) => expect(kanca.sendenYokMu(m)).toBe(false),
  )
})

describe('INV-RECEP-BEKLENTI-2: çelişki kaynakları', () => {
  it('(b) tabloda Durum=Onayında satırı varsa çelişkidir', () => {
    const m = `${SENDEN_YOK}\n\n| ARC No | İş | Durum | Önerim |\n|---|---|---|---|\n| ARC-1 | x | Onayında | evet |\n| ARC-2 | y | Sürüyor | — |\n`
    const s = kanca.degerlendir(m, () => ({ kartlar: [] }))
    expect(s.cakisma).toBe(true)
    expect(s.tablo).toHaveLength(1)
    expect(s.tablo[0]).toContain('ARC-1')
  })

  it('tabloda yalnız Sürüyor/Bitti varsa ve kart yoksa çelişki YOK (yanlış alarm olmaz)', () => {
    const m = `${SENDEN_YOK}\n\n| ARC No | İş | Durum |\n|---|---|---|\n| ARC-2 | y | Sürüyor |\n| ARC-3 | z | Bitti |\n`
    expect(kanca.degerlendir(m, () => ({ kartlar: [] })).cakisma).toBe(false)
  })

  it('(a) etiketli açık kart varsa çelişkidir; kalıp yoksa pano hiç sorulmaz', () => {
    let sorulan = 0
    const kaynak = () => {
      sorulan++
      return { kartlar: ['ARC-9 · onay bekleyen'] }
    }
    expect(kanca.degerlendir(SENDEN_YOK, kaynak).cakisma).toBe(true)
    sorulan = 0
    expect(kanca.degerlendir('Özet. Onayında satırı var ama kalıp yok.', kaynak).cakisma).toBe(false)
    expect(sorulan).toBe(0)
  })

  it('pano okunamazsa fail-open: yalnız tablo ölçülür, olculemedi taşınır', () => {
    const s = kanca.degerlendir(SENDEN_YOK, () => ({ olculemedi: 'Kanban betiği çalışmadı' }))
    expect(s.cakisma).toBe(false)
    expect(s.olculemedi).toContain('Kanban')
  })
})

describe('INV-RECEP-BEKLENTI-3: pano süzgeci (yalnız o pencerenin panosu, yalnız açık kart)', () => {
  it('başka panonun, Done ve tamamlanmış kartı sayılmaz; kendi panosundaki açık kart sayılır', () => {
    kanbanYaz({
      ok: true,
      tasks: [
        gorev('ARC-10 · açık', 'VentHub ARAÇ'),
        gorev('ARC-11 · kapalı', 'VentHub ARAÇ', { status: 'completed', columnId: 'done' }),
        gorev('ALT-5 · başka pano', 'VentHub ALTYAPI'),
      ],
    })
    const r = kanca.acikBeklentiKartlari('ARAC')
    expect(r.kartlar).toEqual(['ARC-10 · açık'])
  })

  it('GEO-SEO rolü "VentHub SEO" panosuna eşlenir', () => {
    kanbanYaz({ ok: true, tasks: [gorev('SEO-4 · açık', 'VentHub SEO'), gorev('ARC-10 · başka', 'VentHub ARAÇ')] })
    expect(kanca.acikBeklentiKartlari('GEO-SEO').kartlar).toEqual(['SEO-4 · açık'])
  })

  it('rol okunamazsa (boş) pano sorulmaz', () => {
    expect(kanca.acikBeklentiKartlari('').kartlar).toEqual([])
  })

  it('Kanban betiği hata verirse olculemedi döner', () => {
    fs.writeFileSync(sahteKanban, 'process.exit(1)\n', 'utf8')
    expect(kanca.acikBeklentiKartlari('ARAC').olculemedi).toBeTruthy()
  })
})

describe('INV-RECEP-BEKLENTI-4: iki aşama, geri çevirmez, uyarı bir kez', () => {
  it('Stop çelişkide exit 0 ile durum yazar; UserPromptSubmit uyarıyı bir kez verir ve siler', () => {
    const m = `${SENDEN_YOK}\n\n| ARC No | İş | Durum | Önerim |\n|---|---|---|---|\n| ARC-1 | x | Onayında | evet |\n`
    const stop = kos({ session_id: 's1', hook_event_name: 'Stop', transcript_path: transkript(m) })
    expect(stop.status).toBe(0)
    expect(stop.stdout).toBe('')
    expect(uyariDosyalari()).toHaveLength(1)

    const ilk = kos({ session_id: 's1', hook_event_name: 'UserPromptSubmit' })
    expect(ilk.status).toBe(0)
    const cikti = JSON.parse(ilk.stdout)
    expect(cikti.hookSpecificOutput.hookEventName).toBe('UserPromptSubmit')
    expect(cikti.hookSpecificOutput.additionalContext).toMatch(/KIRMIZI.*ARC-166.*Onayında/)
    expect(uyariDosyalari()).toHaveLength(0)

    expect(kos({ session_id: 's1', hook_event_name: 'UserPromptSubmit' }).stdout).toBe('')
  })

  it('çelişki yoksa durum dosyası yazılmaz', () => {
    const r = kos({ session_id: 's2', hook_event_name: 'Stop', transcript_path: transkript('Bitti. ' + SENDEN_YOK) })
    expect(r.status).toBe(0)
    expect(uyariDosyalari()).toHaveLength(0)
  })

  it('bozuk girdi ve vana: fail-open', () => {
    expect(spawnSync(process.execPath, [KANCA], { input: 'bozuk', encoding: 'utf8' }).status).toBe(0)
    expect(spawnSync(process.execPath, [KANCA], { input: 'null', encoding: 'utf8' }).status).toBe(0)
    const m = `${SENDEN_YOK}\n\n| İş | Durum |\n|---|---|\n| x | Onayında |\n`
    const vana = spawnSync(process.execPath, [KANCA], {
      input: JSON.stringify({ session_id: 's3', hook_event_name: 'Stop', transcript_path: transkript(m) }),
      encoding: 'utf8',
      env: { ...process.env, RECEP_BEKLENTI_DURUM_DIZINI: durum, VENTHUB_RECEP_BEKLENTI_KAPAT: '1' },
    })
    expect(vana.status).toBe(0)
    expect(uyariDosyalari()).toHaveLength(0)
  })
})
