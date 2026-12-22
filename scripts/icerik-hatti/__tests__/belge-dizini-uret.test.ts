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

  it('üretilmiş dosya: 42 satır, tekil aile, 40 pdf anahtarı, 2 anahtarsız eski satır, tüm markalar katalogda', () => {
    expect(veri).toHaveLength(42)
    expect(new Set(veri.map((s: { aile: string }) => s.aile)).size).toBe(42)
    expect(veri.filter((s: { pdf: string | null }) => s.pdf).length).toBe(40)
    expect(veri.filter((s: { pdf: string | null }) => !s.pdf).map((s: { aile: string }) => s.aile).sort()).toEqual(['seat-jet', 'storm'])
    expect(veri.every((s: { marka: string; durum: string }) => MARKALAR.includes(s.marka) && DURUMLAR.includes(s.durum))).toBe(true)
    expect(denetle(veri)).toEqual([])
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
