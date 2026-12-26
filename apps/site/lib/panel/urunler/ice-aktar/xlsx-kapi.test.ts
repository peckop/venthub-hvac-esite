// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const izle = vi.hoisted(() => ({ yuklendi: 0 }))
vi.mock('read-excel-file/browser', async (asil) => {
  izle.yuklendi += 1
  return asil()
})

import { xlsxDosyasiniOku } from './xlsx-baglayici'
import { testDosyasi, xlsxBayti } from './xlsx-test-destek'

describe('kapı paketten ÖNCE: reddedilen dosyada paket yüklenmez', () => {
  beforeEach(() => {
    izle.yuklendi = 0
  })

  it('5 MB üstü bayt dizisi (gerçek bayt) reddedilir, paket dinamik içe alınmaz', async () => {
    const buyuk = testDosyasi('a.xlsx', new Uint8Array(5 * 1024 * 1024 + 1))
    expect(await xlsxDosyasiniOku(buyuk)).toEqual({ ok: false, sebep: 'boyut' })
    expect(izle.yuklendi).toBe(0)
  })

  it('yanlış uzantı ve boş dosya da paketi yüklemez', async () => {
    expect(await xlsxDosyasiniOku(testDosyasi('a.xls', new Uint8Array(10)))).toEqual({ ok: false, sebep: 'uzanti' })
    expect(await xlsxDosyasiniOku(testDosyasi('a.csv', new Uint8Array(10)))).toEqual({ ok: false, sebep: 'uzanti' })
    expect(await xlsxDosyasiniOku(testDosyasi('a.xlsx', new Uint8Array(0)))).toEqual({ ok: false, sebep: 'bos' })
    expect(izle.yuklendi).toBe(0)
  })

  it('pozitif kontrol: geçerli küçük dosyada paket YÜKLENİR ve okunur (dedektör gerçekten çalışıyor)', async () => {
    const s = await xlsxDosyasiniOku(testDosyasi('a.xlsx', xlsxBayti([{ ad: 'A', satirlar: [['model_kodu'], ['X']] }])))
    expect(s.ok).toBe(true)
    expect(izle.yuklendi).toBe(1)
  })
})
