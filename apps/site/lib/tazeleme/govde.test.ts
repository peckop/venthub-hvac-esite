import { describe, expect, it } from 'vitest'

import { GOVDE_SINIRI_BAYT, sinirliGovdeOku } from './govde'

/** Başlıksız akış gövdesi: `content-length` yok, sınır ancak okurken anlaşılır. */
function akisIstegi(bayt: number, parca = 16 * 1024): Request {
  let kalan = bayt
  const akis = new ReadableStream<Uint8Array>({
    pull(denetleyici) {
      if (kalan <= 0) {
        denetleyici.close()
        return
      }
      const n = Math.min(parca, kalan)
      kalan -= n
      denetleyici.enqueue(new Uint8Array(n).fill(97))
    },
  })
  return new Request('http://yerel/api/webhook/supabase', { method: 'POST', body: akis, duplex: 'half' } as RequestInit)
}

describe('sinirliGovdeOku (EDG-9, imzadan önce boyut sınırı)', () => {
  it('sınır altı gövde olduğu gibi okunur', async () => {
    const govde = JSON.stringify({ type: 'UPDATE', table: 'products' })
    const sonuc = await sinirliGovdeOku(new Request('http://yerel/x', { method: 'POST', body: govde }))
    expect(sonuc).toEqual({ tur: 'tamam', metin: govde })
  })

  it('content-length sınırı aşıyorsa gövde hiç okunmadan büyük', async () => {
    const istek = new Request('http://yerel/x', {
      method: 'POST',
      body: 'a',
      headers: { 'content-length': String(GOVDE_SINIRI_BAYT + 1) },
    })
    expect(await sinirliGovdeOku(istek)).toEqual({ tur: 'buyuk' })
  })

  it('başlıksız büyük akış okurken kesilir', async () => {
    expect(await sinirliGovdeOku(akisIstegi(GOVDE_SINIRI_BAYT + 1))).toEqual({ tur: 'buyuk' })
  })

  it('tam sınırdaki akış geçer', async () => {
    const sonuc = await sinirliGovdeOku(akisIstegi(GOVDE_SINIRI_BAYT))
    expect(sonuc.tur).toBe('tamam')
    expect(sonuc.tur === 'tamam' ? sonuc.metin.length : -1).toBe(GOVDE_SINIRI_BAYT)
  })

  it('çok baytlı UTF-8 parça sınırında bozulmaz', async () => {
    const govde = 'ğüşıöç'.repeat(1000)
    const sonuc = await sinirliGovdeOku(new Request('http://yerel/x', { method: 'POST', body: govde }))
    expect(sonuc).toEqual({ tur: 'tamam', metin: govde })
  })
})
