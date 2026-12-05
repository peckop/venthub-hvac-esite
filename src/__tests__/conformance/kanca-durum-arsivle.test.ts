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
const ESKI = '## 2026-10-01 eski\nbir\n## alt baslik tarihsiz\niki\n'
const YENI = '## 2026-12-04 yeni\nuc\n'
const SIMDI = Date.UTC(2026, 11, 5)

describe('INV-DURUM-ARSIV-1', () => {
  it('kuru koşu yazmaz; --yaz taşır, hiçbir satır kaybolmaz, değişiklik zamanı korunur', () => {
    const d = path.join(gecici, 'x-state.md')
    fs.writeFileSync(d, BAS + ESKI + YENI)
    const eskiZaman = new Date(Date.UTC(2026, 11, 4))
    fs.utimesSync(d, eskiZaman, eskiZaman)

    expect(a.arsivle(d, { simdi: SIMDI }).tasinan).toBe(2)
    expect(fs.readFileSync(d, 'utf8')).toBe(BAS + ESKI + YENI)

    const r = a.arsivle(d, { simdi: SIMDI, yaz: true })
    expect(fs.readFileSync(d, 'utf8')).toBe(BAS + YENI)
    expect(fs.readFileSync(r.arsiv, 'utf8')).toBe(ESKI)
    expect(path.basename(path.dirname(r.arsiv))).toBe('arsiv')
    expect(fs.statSync(d).mtimeMs).toBe(eskiZaman.getTime())
  })

  it('sabotaj: tek eski blok SON blok olduğu için taşınmaz', () => {
    const d = path.join(gecici, 'y-state.md')
    fs.writeFileSync(d, ESKI.slice(0, ESKI.indexOf('## alt')))
    expect(a.arsivle(d, { simdi: SIMDI, yaz: true })).toMatchObject({ tasinan: 0, yazildi: false })
  })
})
