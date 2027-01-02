import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DURUMLAR, MARKALAR, denetle, satirNesnesi, uret } from '../belge-dizini-uret.mjs'

const veri = JSON.parse(readFileSync(join(__dirname, '..', 'veri', 'belge-katalog-dizini.json'), 'utf8'))

describe('belge-dizini-uret (KTL-170)', () => {
  it('konumsal satır Ürün sözleşmesindeki nesneye çevrilir; ikinci kez gelen sayfa ve dil kolonu yoktur', () => {
    const r = ['air-door', 'Air Door', 'Vortice', 4, ['en'], ['s1'], 'katalog/air-door/z3.jpg', true, 'katalog/vortice/a.pdf', 8.3, 8, 'en', '2025-05', 'guncel', 'a.pdf']
    expect(satirNesnesi(r)).toEqual({
      aile: 'air-door', ad: 'Air Door', marka: 'Vortice', sayfaSayisi: 8, diller: ['en'], seriler: ['s1'], kapak: 'katalog/air-door/z3.jpg',
      katmanli: true, pdf: 'katalog/vortice/a.pdf', mb: 8.3, baski: '2025-05', durum: 'guncel', dosyaAdi: 'a.pdf',
    })
  })

  it('anahtarsız ya da boş alan null kalır, adres uydurulmaz', () => {
    const n = satirNesnesi(['storm', 'Storm', 'SEAT', 1, ['en'], [], 'katalog/storm/z1.jpg', false, null, null, null, null, null, 'eski', 'Storm_series.pdf'])
    expect(n.pdf).toBeNull()
    expect(n.mb).toBeNull()
    expect(n.baski).toBeNull()
    expect(n.sayfaSayisi).toBeNull()
  })

  it('üretilmiş dosya: 42 satır, tekil aile, 42 pdf anahtarı (seat-jet ve storm KTL-358 ile bağlandı), tüm markalar katalogda', () => {
    expect(veri).toHaveLength(42)
    expect(new Set(veri.map((s: { aile: string }) => s.aile)).size).toBe(42)
    expect(veri.filter((s: { pdf: string | null }) => s.pdf).length).toBe(42)
    expect(veri.every((s: { marka: string; durum: string }) => MARKALAR.includes(s.marka) && DURUMLAR.includes(s.durum))).toBe(true)
    expect(denetle(veri)).toEqual([])
  })

  it('KTL-358: SEAT JET ve STORM aynı SEAT broşürüne bağlı; CA WE D ve Radon serileri In-Line Fans satırında', () => {
    const bul = (a: string) => veri.find((s: { aile: string }) => s.aile === a)
    expect(bul('seat-jet').pdf).toBe(bul('seat').pdf)
    expect(bul('storm').pdf).toBe(bul('seat').pdf)
    expect(bul('ca-in-line').seriler).toEqual(expect.arrayContaining(['vortice-ca-we-d', 'vortice-radon-range-circular', 'vortice-radon-range-roof']))
  })

  it('denetim: yinelenen aile, geçersiz marka, uyuşmayan anahtar ve dosya adı yakalanır', () => {
    const iyi = { aile: 'a', ad: 'A', marka: 'Vortice', kapak: 'katalog/a/z1.jpg', pdf: 'katalog/vortice/x.pdf', dosyaAdi: 'x.pdf', durum: 'guncel' }
    expect(denetle([iyi])).toEqual([])
    expect(denetle([iyi, iyi])[0]).toMatch(/yinelenen/)
    expect(denetle([{ ...iyi, marka: 'Yok' }])[0]).toMatch(/marka katalogda yok/)
    expect(denetle([{ ...iyi, dosyaAdi: 'y.pdf' }])[0]).toMatch(/dosya adıyla/)
    expect(denetle([{ ...iyi, pdf: 'katalog/seat/x.pdf' }])[0]).toMatch(/pdf anahtarındaki marka/)
  })

  it('kaynak dosyanın özeti uyuşmazsa üretim durur', () => {
    expect(() => uret(Buffer.from('{}'))).toThrow(/özeti uyuşmuyor/)
  })
})
