import { describe, expect, it } from 'vitest'

import { OLCUM_TEKLIFLERI, olcumOkumasi } from './olcum-ornek'

/** Ölçüm örnek verisi prototipteki 18 kayıtla aynıdır (tablo.json): sayılar prototipin alt toplam satırından ("1.847.450,00 ₺", 18 teklif) alınmıştır. */
describe('ölçüm örnek verisi (prototipin 18 kaydı)', () => {
  it('18 kayıt, numaralar TK20260034-49, 51, 52', () => {
    expect(OLCUM_TEKLIFLERI).toHaveLength(18)
    const no = OLCUM_TEKLIFLERI.map((r) => r.quote_no).sort()
    expect(no[0]).toBe('TK20260034')
    expect(no).toContain('TK20260047')
    expect(no).toContain('TK20260051')
    expect(no).toContain('TK20260052')
    expect(no).not.toContain('TK20260050')
  })

  it('net tutarların toplamı prototipin alt satırıyla aynı: 1.847.450 ₺; kalem tutarları her teklifte net tutara eşit', () => {
    const toplam = OLCUM_TEKLIFLERI.reduce((t, r) => t + Number(r.total_amount), 0)
    expect(toplam).toBe(1_847_450)
    for (const r of OLCUM_TEKLIFLERI) {
      const kalemler = r.venthub_quote_items as { line_total: number }[]
      expect(kalemler.reduce((t, k) => t + k.line_total, 0), String(r.quote_no)).toBe(r.total_amount)
    }
  })

  it('üretimdeki çözücüden geçer: 18 kayıt okunur, kalem sayısı prototipteki gibi (TK20260047: 22)', () => {
    const o = olcumOkumasi(false)
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.teklifler).toHaveLength(18)
    expect(o.teklifler.find((t) => t.no === 'TK20260047')?.kalemler).toHaveLength(22)
    expect(o.teklifler.find((t) => t.no === 'TK20260034')?.genel).toBe(105960)
  })
})
