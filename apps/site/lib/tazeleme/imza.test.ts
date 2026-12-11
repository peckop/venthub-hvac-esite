// @vitest-environment node
import { createHmac, randomBytes } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { IMZA_PENCERESI_MS, imzaDogrula, imzaTekrarKumesiniSifirla, imzaTekrariMi, imzaUret } from './imza'

/**
 * INV-YENI-SITE-TAZELEME-6 (ALT-261 parça H) · imza ve tekrar kümesi: eski uçtaki `src/lib/webhook/imza.ts` ile aynı
 * sözleşme (canlı DB tetiği bu imzayla çağırıyor). Beklenen imza `createHmac` ile elle kurulur; sır her koşuda üretilir.
 */
const SIR = randomBytes(24).toString('hex')
const ZAMAN_SN = '1800000000'
const SIMDI_MS = 1_800_000_000_000
const GOVDE = '{"event_id":"x","table":"katalog_model"}'

const elle = (sir: string, zaman: string, govde: string): string => createHmac('sha256', sir).update(`${zaman}.${govde}`).digest('hex')

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  stderr.mockRestore()
})

describe('imza biçimi', () => {
  it('imza = hex(HMAC-SHA256(sır, "<zaman>.<ham gövde>"))', () => {
    expect(imzaUret(SIR, ZAMAN_SN, GOVDE)).toBe(elle(SIR, ZAMAN_SN, GOVDE))
    expect(imzaUret(SIR, ZAMAN_SN, GOVDE)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('zaman damgası ve gövde imzaya girer (ikisinden biri değişince imza değişir)', () => {
    expect(imzaUret(SIR, ZAMAN_SN, GOVDE)).not.toBe(imzaUret(SIR, '1800000001', GOVDE))
    expect(imzaUret(SIR, ZAMAN_SN, GOVDE)).not.toBe(imzaUret(SIR, ZAMAN_SN, `${GOVDE} `))
  })
})

describe('imzaDogrula', () => {
  const dogrula = (ek: Partial<Parameters<typeof imzaDogrula>[0]> = {}) =>
    imzaDogrula({ secrets: [SIR], zamanSn: ZAMAN_SN, imza: elle(SIR, ZAMAN_SN, GOVDE), hamGovde: GOVDE, simdiMs: SIMDI_MS, ...ek })

  it('doğru imza gecerli; büyük harfli hex de kabul edilir (kanonik küçük harfe çevrilir)', () => {
    expect(dogrula()).toBe('gecerli')
    expect(dogrula({ imza: elle(SIR, ZAMAN_SN, GOVDE).toUpperCase() })).toBe('gecerli')
  })

  it('imza yoksa imza-yok; boş sır listesi hiçbir imzayı geçirmez (gecersiz)', () => {
    expect(dogrula({ imza: null })).toBe('imza-yok')
    expect(dogrula({ imza: '' })).toBe('imza-yok')
    expect(dogrula({ secrets: [] })).toBe('gecersiz')
  })

  it('yanlış sır, değişmiş gövde ve farklı uzunlukta imza gecersiz', () => {
    expect(dogrula({ secrets: [randomBytes(24).toString('hex')] })).toBe('gecersiz')
    expect(dogrula({ hamGovde: `${GOVDE} ` })).toBe('gecersiz')
    expect(dogrula({ imza: 'abc' })).toBe('gecersiz')
  })

  it('kabul edilen sırlardan biri eşleşirse gecerli (rotasyon penceresi)', () => {
    const yeni = randomBytes(24).toString('hex')
    expect(dogrula({ secrets: [SIR, yeni], imza: elle(yeni, ZAMAN_SN, GOVDE) })).toBe('gecerli')
  })

  it(`pencere sınırı: tam ${IMZA_PENCERESI_MS / 1000} sn gecerli, 1 ms ötesi bayat (iki yönde)`, () => {
    expect(IMZA_PENCERESI_MS).toBe(300_000)
    expect(dogrula({ simdiMs: SIMDI_MS + IMZA_PENCERESI_MS })).toBe('gecerli')
    expect(dogrula({ simdiMs: SIMDI_MS + IMZA_PENCERESI_MS + 1 })).toBe('bayat')
    expect(dogrula({ simdiMs: SIMDI_MS - IMZA_PENCERESI_MS })).toBe('gecerli')
    expect(dogrula({ simdiMs: SIMDI_MS - IMZA_PENCERESI_MS - 1 })).toBe('bayat')
  })

  it('zaman damgası eksik ya da 9-12 haneli sayı değilse bayat (imza doğru olsa bile)', () => {
    for (const zamanSn of [null, '', 'abc', '12345678', '1234567890123', '1.8e9', ' 1800000000']) {
      expect(dogrula({ zamanSn, imza: elle(SIR, zamanSn ?? '', GOVDE) }), String(zamanSn)).toBe('bayat')
    }
  })
})

describe('imzaTekrariMi (bellek içi tekrar kümesi)', () => {
  it('aynı imza pencere içinde ikinci kez tekrar sayılır, pencere dolunca yeniden kabul edilir', () => {
    expect(imzaTekrariMi('a'.repeat(64), SIMDI_MS)).toBe(false)
    expect(imzaTekrariMi('a'.repeat(64), SIMDI_MS + 1000)).toBe(true)
    expect(imzaTekrariMi('b'.repeat(64), SIMDI_MS + 1000)).toBe(false)
    expect(imzaTekrariMi('a'.repeat(64), SIMDI_MS + IMZA_PENCERESI_MS + 1)).toBe(false)
  })

  it('küme 2000 kaydı aşınca en eski imza atılır ve GÖRÜNÜR uyarı yazılır (sessiz kırpma yok)', () => {
    for (let i = 0; i < 2000; i += 1) expect(imzaTekrariMi(`k${i}`, SIMDI_MS)).toBe(false)
    expect(stderr).not.toHaveBeenCalled()
    expect(imzaTekrariMi('yeni-imza', SIMDI_MS)).toBe(false)
    expect(JSON.stringify(stderr.mock.calls)).toContain('webhook-imza-tekrar-kumesi-doldu')
    expect(imzaTekrariMi('k0', SIMDI_MS)).toBe(false) // en eski atıldı
    expect(imzaTekrariMi('k1999', SIMDI_MS)).toBe(true)
  })
})
