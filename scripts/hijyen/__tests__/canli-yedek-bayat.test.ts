// @vitest-environment node
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-CANLI-YEDEK-BAYAT-1 · ALT-346: canlı DB gece yedeği "bugün koşmadı / yeniden denemelerde düştü" uyarısı (`canliYedekBayatSatiri`, SessionStart).
 * Görev 18:00 UTC koşar; beklenen son koşu = (şimdi - 3 sa) öncesindeki en yakın 18:00 UTC. En son yedek ondan eskiyse uyarı.
 * Ölçülen vaka: 20 Aralık 18:00Z yedeği sonrası 21 Aralık gecesi düştü; 22 Aralık 07:35Z'de uyarı "37 sa" göstermeliydi.
 */
const require = createRequire(import.meta.url)
const modul = require(path.resolve(__dirname, '../hafiza-yedek.cjs')) as {
  canliYedekBayatSatiri: (olay: string, dizin?: string, simdiMs?: number) => string | null
}

let dizin = ''
const s = (iso: string): number => Date.parse(iso)
const yedekYaz = (ad: string): void => fs.writeFileSync(path.join(dizin, ad), 'x')

beforeAll(() => {
  dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'canli-yedek-bayat-'))
})
afterAll(() => {
  fs.rmSync(dizin, { recursive: true, force: true })
})

describe('INV-CANLI-YEDEK-BAYAT-1', () => {
  it('bir gece atlandıysa uyarır ve yaşı saat olarak yazar (22 Aralık vakası: 37 sa)', () => {
    yedekYaz('yedek-20261220T180020Z.vhenc')
    const satir = modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-22T07:35:00Z'))
    expect(satir).toMatch(/^⚠CANLI DB YEDEĞİ BAYAT: son yedek 37 sa önce \(yedek-20261220T180020Z\.vhenc\)/)
  })

  it('3 saatlik pay: koşu saatinden hemen sonra (makine geç açılabilir) uyarmaz; pay bitince uyarır', () => {
    expect(modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-21T20:59:00Z'))).toBeNull()
    expect(modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-21T21:01:00Z'))).not.toBeNull()
  })

  it('o gecenin yedeği varsa uyarmaz; sonraki gece atlanana kadar uyarmaz', () => {
    yedekYaz('yedek-20261221T180041Z.vhenc')
    expect(modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-22T07:35:00Z'))).toBeNull()
    expect(modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-22T20:59:00Z'))).toBeNull()
    expect(modul.canliYedekBayatSatiri('SessionStart', dizin, s('2026-12-22T21:30:00Z'))).toMatch(/BAYAT: son yedek 27 sa önce/)
  })

  it('manifest ve yazım artıkları sayılmaz; yalnız yedek-*.vhenc', () => {
    const bos = fs.mkdtempSync(path.join(os.tmpdir(), 'canli-yedek-bayat-bos-'))
    fs.writeFileSync(path.join(bos, 'yedek-20261221T180041Z.manifest.json'), '{}')
    fs.writeFileSync(path.join(bos, '.yazim-20261221T180041Z.tmp'), 'x')
    expect(modul.canliYedekBayatSatiri('SessionStart', bos, s('2026-12-22T07:35:00Z'))).toMatch(/BAYAT: hiç yok/)
    fs.rmSync(bos, { recursive: true, force: true })
  })

  it('fail-open: dizin yoksa (Drive bağlı değil) null; SessionStart dışı olayda null; vana kapatır', () => {
    expect(modul.canliYedekBayatSatiri('SessionStart', path.join(dizin, 'yok'), s('2026-12-22T07:35:00Z'))).toBeNull()
    expect(modul.canliYedekBayatSatiri('UserPromptSubmit', path.join(dizin, 'yok2'), s('2026-12-22T07:35:00Z'))).toBeNull()
    const eski = fs.mkdtempSync(path.join(os.tmpdir(), 'canli-yedek-bayat-eski-'))
    fs.writeFileSync(path.join(eski, 'yedek-20261201T180000Z.vhenc'), 'x')
    expect(modul.canliYedekBayatSatiri('UserPromptSubmit', eski, s('2026-12-22T07:35:00Z'))).toBeNull()
    process.env.VENTHUB_YEDEK_UYARI_KAPAT = '1'
    try {
      expect(modul.canliYedekBayatSatiri('SessionStart', eski, s('2026-12-22T07:35:00Z'))).toBeNull()
    } finally {
      delete process.env.VENTHUB_YEDEK_UYARI_KAPAT
    }
    expect(modul.canliYedekBayatSatiri('SessionStart', eski, s('2026-12-22T07:35:00Z'))).not.toBeNull()
    fs.rmSync(eski, { recursive: true, force: true })
  })
})
