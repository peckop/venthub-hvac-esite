import { describe, expect, it } from 'vitest'
import { AILE_KODU, argumanlar, geriAlmaPlani, planKur, raporDenetle, SKULAR } from '../katalog-taslaga-cek.mjs'

const yayinda = SKULAR.map((sku) => ({ sku, durum: 'yayinda' }))
const aile = { kod: AILE_KODU, durum: 'yayinda' }

describe('katalog-taslaga-cek (KTL-398, OPS-1018)', () => {
  it('yedi CA MD modeli ve seri kodu sabit; CA V0 kodları listede yok', () => {
    expect(SKULAR).toHaveLength(7)
    for (const s of ['VRT-16034', 'VRT-16044', 'VRT-16054', 'VRT-16064', 'VRT-16154']) expect(SKULAR).not.toContain(s)
  })

  it('yalnız model: tek adım, 7 satır, hedef taslak; --aile ile ikinci adım aile', () => {
    const p = planKur(yayinda, aile)
    expect(p.hatalar).toEqual([])
    expect(p.adimlar.map((d: { ad: string }) => d.ad)).toEqual(['model'])
    expect(p.adimlar[0].satirlar.every((s: { durum: string }) => s.durum === 'taslak')).toBe(true)
    const t = planKur(yayinda, aile, { aileDahil: true })
    expect(t.adimlar.map((d: { ad: string }) => d.ad)).toEqual(['model', 'aile'])
  })

  it('eksik model, zaten taslak model ya da beklenmeyen model ön koşulu reddeder', () => {
    expect(planKur(yayinda.slice(1), aile).hatalar[0]).toMatch(/VRT-16107: canlıda yok/)
    expect(planKur([{ sku: 'VRT-16107', durum: 'taslak' }, ...yayinda.slice(1)], aile).hatalar[0]).toMatch(/durum taslak/)
    expect(planKur([...yayinda, { sku: 'VRT-16154', durum: 'yayinda' }], aile).hatalar).toContain('beklenmeyen model listeye girdi')
    expect(planKur(yayinda, { kod: AILE_KODU, durum: 'taslak' }, { aileDahil: true }).hatalar[0]).toMatch(/durum taslak/)
  })

  it('geri alma önce aileyi, sonra modelleri yedekteki önceki durumla yazar', () => {
    const plan = geriAlmaPlani({ aile: { kod: AILE_KODU, durum: 'yayinda' }, modeller: yayinda })
    expect(plan.map((d: { ad: string }) => d.ad)).toEqual(['aile', 'model'])
    expect(plan[1].satirlar).toHaveLength(7)
    expect(geriAlmaPlani({ aile: null, modeller: yayinda }).map((d: { ad: string }) => d.ad)).toEqual(['model'])
  })

  it('kuru koşu raporu: durum dışı kolon, silme ve ekleme reddedilir', () => {
    expect(raporDenetle({ ok: true, ozet: { toplam: 7 }, satirlar: [{ sira: 1, fark: { durum: {} } }] }, 7)).toEqual([])
    expect(raporDenetle({ ok: true, ozet: { toplam: 7, sil: 1, ekle: 1 }, satirlar: [] }, 7)).toHaveLength(2)
    expect(raporDenetle({ ok: true, ozet: { toplam: 7 }, satirlar: [{ sira: 2, fark: { ad_tr: 1 } }] }, 7)[0]).toMatch(/durum dışı kolon/)
  })

  it('argümanlar: yaz ve aile bayrakları değer istemez', () => {
    expect(argumanlar(['--kiraci', 'k', '--cikti', 'd', '--aile', '--yaz'])).toMatchObject({ aile: true, yaz: true })
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
  })
})
