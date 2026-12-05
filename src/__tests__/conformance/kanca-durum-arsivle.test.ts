/**
 * INV-DURUM-ARSIV-1 · ARC-341: eski durum blokları SİLİNMEDEN arşive taşınır; son blok ve tarihsiz baş yerinde kalır.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const a = gerek(path.resolve(__dirname, '../../../scripts/hijyen/durum-arsivle.cjs')) as {
  arsivle: (d: string, s: { simdi?: number; gun?: number; yaz?: boolean }) => { tasinan: number; kalan: number; arsiv: string; yazildi: boolean }
}

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'durum-arsiv-'))
afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))

const BAS = '---\noriginSessionId: x\n---\n## tarihsiz giris\nkalici\n'
const ESKI = '## 2026-10-01 eski\nbir\n## alt baslik tarihsiz\niki\n## 2026-10-02 eski\niki-b\n'
const YENI = '## 2026-12-04 yeni\nuc\n'
const SIMDI = Date.UTC(2026, 11, 5)

describe('INV-DURUM-ARSIV-1', () => {
  it('kuru koşu yazmaz; --yaz taşır, hiçbir satır kaybolmaz, değişiklik zamanı korunur', () => {
    const d = path.join(gecici, 'x-state.md')
    fs.writeFileSync(d, BAS + ESKI + YENI)
    const eskiZaman = new Date(Date.UTC(2026, 11, 4))
    fs.utimesSync(d, eskiZaman, eskiZaman)

    expect(a.arsivle(d, { simdi: SIMDI }).tasinan).toBe(3)
    expect(fs.readFileSync(d, 'utf8')).toBe(BAS + ESKI + YENI)

    const r = a.arsivle(d, { simdi: SIMDI, yaz: true })
    expect(fs.readFileSync(d, 'utf8')).toBe(BAS + YENI)
    expect(fs.readFileSync(r.arsiv, 'utf8')).toBe(ESKI)
    expect(path.basename(path.dirname(r.arsiv))).toBe('arsiv')
    expect(fs.statSync(d).mtimeMs).toBe(eskiZaman.getTime())
  })

  it('"4 Ara" biçimi okunur, birden çok tarihte en yeni sayılır; tarihsiz blok SONRAKİ tarihe bağlanır', () => {
    const d = path.join(gecici, 'z-state.md')
    const cokEski = '## 3 Eki 10:00 eski\na\n'
    const taze = '## LISTE tarihsiz ama sonrasi taze\nb\n## 4 Ara 16:58 (karar 2026-09-27 takibi)\nc\n'
    const son = '## 5 Aralık 2026 son\nd\n'
    fs.writeFileSync(d, cokEski + taze + son)
    const r = a.arsivle(d, { simdi: SIMDI, yaz: true })
    expect(r.tasinan).toBe(1)
    expect(fs.readFileSync(d, 'utf8')).toBe(taze + son)
    expect(fs.readFileSync(r.arsiv, 'utf8')).toBe(cokEski)
  })

  it('ikinci taşıma arşivin ÜSTÜNE yazmaz (satır sonu eksikse tamamlar); --gun dikkate alınır; geçici dosya kalmaz', () => {
    const d = path.join(gecici, 'w-state.md')
    const bir = '## 2026-11-20 bir\n1\n'
    fs.writeFileSync(d, bir + YENI)
    fs.mkdirSync(path.join(gecici, 'arsiv'), { recursive: true })
    const arsiv = path.join(gecici, 'arsiv', 'w-state-arsiv.md')
    fs.writeFileSync(arsiv, '## once\nsatir sonu yok')
    expect(a.arsivle(d, { simdi: SIMDI, yaz: true }).tasinan).toBe(0)
    expect(a.arsivle(d, { simdi: SIMDI, gun: 10, yaz: true }).tasinan).toBe(1)
    expect(fs.readFileSync(arsiv, 'utf8')).toBe('## once\nsatir sonu yok\n' + bir)
    expect(fs.existsSync(d + '.tmp')).toBe(false)
  })

  it('sabotaj: tek eski blok SON blok olduğu için taşınmaz', () => {
    const d = path.join(gecici, 'y-state.md')
    fs.writeFileSync(d, ESKI.slice(0, ESKI.indexOf('## alt')))
    expect(a.arsivle(d, { simdi: SIMDI, yaz: true })).toMatchObject({ tasinan: 0, yazildi: false })
  })
})
