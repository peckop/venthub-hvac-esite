/**
 * ARC-455: `pnpm test:ilgili` (scripts/ci/test-sec.cjs --yerel) her koşuda JSON rapor yazar ve kırmızıları ortam/zaman aşımı ya da gerçek diye sınıflar.
 * Burada yalnız SAF sınıflama ve yol/vana bağı ölçülür (vitest koşturulmaz).
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
const sec = require_(path.join(KOK, 'scripts', 'ci', 'test-sec.cjs')) as {
  kosuOzeti: (j: string, kok?: string) => { kirmizi: { dosya: string; sure: number; hata: string; sinif: string }[]; ortam: number; gercek: number } | null
  raporYolu: (o?: Record<string, string>) => string
  raporuBitir: (yol: string, kok: string, bosMB: number, yaz: (m: string) => void) => void
}

const dosya = (name: string, status: string, hata?: string) => ({
  name,
  status,
  startTime: 1000,
  endTime: 6000,
  assertionResults: hata ? [{ status: 'failed', failureMessages: [hata + '\n   at x'] }] : [{ status: 'passed', failureMessages: [] }],
})

describe('ARC-455 test:ilgili rapor sınıflaması', () => {
  it('kırmızı dosyayı ilk hata satırı ve süreyle çıkarır; yeşil dosyayı saymaz', () => {
    const j = JSON.stringify({ testResults: [dosya('/k/a.test.ts', 'passed'), dosya('/k/b.test.ts', 'failed', 'AssertionError: expected 1 to be 2')] })
    const o = sec.kosuOzeti(j, '/k')
    expect(o?.kirmizi).toHaveLength(1)
    expect(o?.kirmizi[0]).toMatchObject({ dosya: 'b.test.ts', sure: 5000, sinif: 'gercek' })
    expect(o?.kirmizi[0]?.hata).toBe('AssertionError: expected 1 to be 2')
  })

  it('zaman aşımı, bellek ve işçi çökmesi ORTAM; mantık hatası GERÇEK; sayılar tutar', () => {
    const j = JSON.stringify({
      testResults: [
        dosya('/k/t1.test.ts', 'failed', 'Error: Test timed out in 20000ms.'),
        dosya('/k/t2.test.ts', 'failed', 'Error: spawnSync node ETIMEDOUT'),
        dosya('/k/t3.test.ts', 'failed', 'FATAL ERROR: heap out of memory'),
        dosya('/k/t4.test.ts', 'failed', 'Error: Worker exited unexpectedly: worker terminated'),
        dosya('/k/g1.test.ts', 'failed', 'AssertionError: beklenen sayı yanlış'),
      ],
    })
    const o = sec.kosuOzeti(j, '/k')
    expect(o).toMatchObject({ ortam: 4, gercek: 1 })
    expect(o?.kirmizi.map((k) => k.sinif)).toEqual(['ortam', 'ortam', 'ortam', 'ortam', 'gercek'])
  })

  it('hata metni yoksa dosya mesajı, o da yoksa "hata metni yok" ve GERÇEK sayılır; bozuk JSON null', () => {
    const o = sec.kosuOzeti(JSON.stringify({ testResults: [{ name: '/k/x.test.ts', status: 'failed', message: 'Cannot find module y', startTime: 0, endTime: 1 }, { name: '/k/z.test.ts', status: 'failed' }] }), '/k')
    expect(o?.kirmizi[0]?.hata).toBe('Cannot find module y')
    expect(o?.kirmizi[1]?.hata).toBe('hata metni yok')
    expect(o?.gercek).toBe(2)
    expect(sec.kosuOzeti('{bozuk')).toBeNull()
    expect(sec.kosuOzeti('{}')).toBeNull()
  })

  it('rapor yolu depo DIŞI sabit: LOCALAPPDATA ya da tmp; ortam değişkeniyle değişir; vana ve JSON reporter kaynakta', () => {
    const yol = sec.raporYolu({ LOCALAPPDATA: '/yerel' })
    expect(yol.replace(/\\/g, '/')).toBe('/yerel/venthub-test-ilgili/son-kosum.json')
    expect(sec.raporYolu({ VENTHUB_TEST_RAPOR_YOLU: '/x/r.json' })).toBe('/x/r.json')
    expect(path.resolve(sec.raporYolu({ LOCALAPPDATA: '/yerel' })).startsWith(KOK)).toBe(false)
    const metin = fs.readFileSync(path.join(KOK, 'scripts', 'ci', 'test-sec.cjs'), 'utf8')
    expect(metin).toContain("VENTHUB_TEST_RAPOR === '0'")
    expect(metin).toContain("'--reporter=json'")
    expect(metin).toContain('--outputFile.json=')
  })
  it('raporuBitir: özet dosyası yazar ve konsola sayıları basar; ANSI/kontrol karakteri temizlenir (denetçi B2/B3)', () => {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'tsr-'))
    const yol = path.join(dizin, 'son-kosum.json')
    fs.writeFileSync(yol, JSON.stringify({ testResults: [dosya('/k/a.test.ts', 'failed', 'Error: Test timed out in 5000ms.'), dosya('/k/b.test.ts', 'failed', '\u001b[31mAssertionError\u001b[0m x\ry')] }))
    const cikti: string[] = []
    sec.raporuBitir(yol, '/k', 1234, (m) => cikti.push(m))
    const toplu = cikti.join('')
    expect(toplu).toContain('2 dosya kırmızı: ortam/zaman aşımı 1, gerçek 1')
    expect(toplu).toContain('1234 MB')
     
    expect(toplu).not.toMatch(/[\u001b\r]/)
    const ozet = JSON.parse(fs.readFileSync(path.join(dizin, 'son-kosum-ozet.json'), 'utf8')) as { bosBellekMB: number; ortam: number; gercek: number }
    expect(ozet).toMatchObject({ bosBellekMB: 1234, ortam: 1, gercek: 1 })
    fs.rmSync(dizin, { recursive: true, force: true })
  })

  it('raporuBitir fail-open: dosya yok (bayat/yazılmamış), bozuk JSON ve yeşil koşu sessiz kalır ve fırlatmaz', () => {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'tsr-'))
    const cikti: string[] = []
    expect(() => sec.raporuBitir(path.join(dizin, 'yok.json'), '/k', 1, (m) => cikti.push(m))).not.toThrow()
    fs.writeFileSync(path.join(dizin, 'bozuk.json'), '{bozuk')
    expect(() => sec.raporuBitir(path.join(dizin, 'bozuk.json'), '/k', 1, (m) => cikti.push(m))).not.toThrow()
    fs.writeFileSync(path.join(dizin, 'yesil.json'), JSON.stringify({ testResults: [dosya('/k/a.test.ts', 'passed')] }))
    sec.raporuBitir(path.join(dizin, 'yesil.json'), '/k', 1, (m) => cikti.push(m))
    expect(cikti).toEqual([])
    fs.rmSync(dizin, { recursive: true, force: true })
  })

  it('bayat rapor önlemi ve sınıflama daraltması kaynakta: koşu öncesi rapor silinir; çıplak timeout/heap kelimesi ortam saymaz', () => {
    const metin = fs.readFileSync(path.join(KOK, 'scripts', 'ci', 'test-sec.cjs'), 'utf8')
    expect(metin).toMatch(/fs\.rmSync\(rapor, \{ force: true \}\)/)
    const o = sec.kosuOzeti(JSON.stringify({ testResults: [dosya('/k/c.test.ts', 'failed', "AssertionError: expected 'timeout' to be 'ok'"), dosya('/k/d.test.ts', 'failed', 'AssertionError: heap size 3 != 4')] }), '/k')
    expect(o).toMatchObject({ ortam: 0, gercek: 2 })
  })
})
