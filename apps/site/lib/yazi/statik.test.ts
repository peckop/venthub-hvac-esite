// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { RotaKaydi } from '../rota'
import { ROTA_TABLOSU } from '../rota'
import yazilar from './fikstur/yazilar.json'
import { yaziBolumuMu, yaziStatikParametreleri } from './statik'

describe('yaziBolumuMu', () => {
  it('yalnız TR bölüm adı yazı bölümüdür; EN adı (knowledge-hub), yanlış dil ve başka bölüm değil', () => {
    expect(yaziBolumuMu('tr', 'bilgi-merkezi')).toBe(true)
    expect(yaziBolumuMu('en', 'knowledge-hub')).toBe(false)
    expect(yaziBolumuMu('en', 'bilgi-merkezi')).toBe(false)
    expect(yaziBolumuMu('tr', 'knowledge-hub')).toBe(false)
    expect(yaziBolumuMu('tr', 'urunler')).toBe(false)
    expect(yaziBolumuMu('tr', 'Bilgi-Merkezi')).toBe(false)
  })
})

describe('yaziStatikParametreleri', () => {
  it('TR: rota tablosundaki her yazı bir {bolum, slug} çiftidir; fikstürdeki 18 yazının slug\'ı hepsi içinde', () => {
    const p = yaziStatikParametreleri('tr')
    expect(p).toHaveLength(18)
    for (const y of yazilar) expect(p, y.kod).toContainEqual({ bolum: 'bilgi-merkezi', slug: expect.any(String) })
    expect(new Set(p.map((x) => x.slug)).size).toBe(18)
  })

  it('EN: yazı rotası üretilmez (boş)', () => {
    expect(yaziStatikParametreleri('en')).toEqual([])
  })

  it('tablodaki liste kökü (kok) çıkmaz; rota tablosu verilebilir ve kural dışı adres fırlatır', () => {
    const tablo: RotaKaydi[] = [
      { tur: 'rehber', kimlik: 'a', adres: { tr: '/tr/bilgi-merkezi/a-slug', en: '' } },
      { tur: 'kok', kimlik: 'bilgi-merkezi', adres: { tr: '/tr/bilgi-merkezi', en: '/en/knowledge-hub' } },
    ]
    expect(yaziStatikParametreleri('tr', tablo)).toEqual([{ bolum: 'bilgi-merkezi', slug: 'a-slug' }])
    expect(() => yaziStatikParametreleri('tr', [{ tur: 'rehber', kimlik: 'x', adres: { tr: '/tr/baska/x', en: '' } }])).toThrow(/uymuyor/)
    expect(ROTA_TABLOSU.length).toBeGreaterThan(0)
  })
})
