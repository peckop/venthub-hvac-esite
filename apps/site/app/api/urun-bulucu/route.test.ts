// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-314: ürün bulucu ağır veri ucu. Sahte olan yalnız veri okuyucusu (DB); dil doğrulaması, oran sınırı ve yanıt başlıkları GERÇEKTİR.
 * Sınanan sözler: dil doğrulaması (400, okuma yok), başarıda önbellek başlığı, bulucu yoksa boş ağır parça, okuma düşünce 500 ve ayrıntısız gövde.
 */

const durum = { dus: false }
const agirOku = vi.fn<(dil: string) => Promise<unknown>>(async () => {
  if (durum.dus) throw new Error('veritabani-baglanti-parolasi-sizdi')
  return { veri: null, eksik: false }
})
vi.mock('@/app/[lang]/(vitrin)/[bolum]/_bilesen/kok-bulucu-veri', () => ({ kokBulucuAgirVerisi: (dil: string) => agirOku(dil) }))

const { GET, dynamic } = await import('./route')

let sayac = 0
function istek(sorgu: string, ip = `198.51.100.${(sayac += 1)}`) {
  return new Request(`http://yerel.test/api/urun-bulucu?${sorgu}`, { headers: { 'x-real-ip': ip } })
}

describe('GET /api/urun-bulucu', () => {
  beforeEach(() => {
    agirOku.mockClear()
    agirOku.mockResolvedValue({ veri: null, eksik: false })
    durum.dus = false
  })

  it('dinamik uç; geçersiz ya da eksik dil 400, okuma yok', async () => {
    expect(dynamic).toBe('force-dynamic')
    expect((await GET(istek(''))).status).toBe(400)
    expect((await GET(istek('lang=de'))).status).toBe(400)
    expect(agirOku).not.toHaveBeenCalled()
  })

  it('başarıda ağır veri ve CDN önbellek başlığı döner', async () => {
    const veri = { modeller: [], urunler: [], turler: [], gruplar: [] }
    agirOku.mockResolvedValue({ veri, eksik: false })
    const yanit = await GET(istek('lang=tr'))
    expect(yanit.status).toBe(200)
    expect(await yanit.json()).toEqual({ durum: 'ok', veri })
    expect(yanit.headers.get('Cache-Control')).toContain('s-maxage=3600')
    expect(agirOku).toHaveBeenCalledWith('tr')
  })

  it('K1: bir grubun okuması düştüyse (eksik) yanıt no-store; stale-while-revalidate hiç yok', async () => {
    agirOku.mockResolvedValue({ veri: { modeller: [], urunler: [], turler: [], gruplar: [] }, eksik: true })
    const eksik = await GET(istek('lang=tr'))
    expect(eksik.headers.get('Cache-Control')).toBe('no-store')
    agirOku.mockResolvedValue({ veri: { modeller: [], urunler: [], turler: [], gruplar: [] }, eksik: false })
    const tam = await GET(istek('lang=tr'))
    expect(tam.headers.get('Cache-Control')).not.toContain('stale-while-revalidate')
    expect(tam.headers.get('Cache-Control')).toContain('max-age=300')
  })

  it('bulucu kurulamıyorsa (null) boş ağır parça verir', async () => {
    agirOku.mockResolvedValue({ veri: null, eksik: false })
    const yanit = await GET(istek('lang=en'))
    expect(await yanit.json()).toEqual({ durum: 'ok', veri: { modeller: [], urunler: [], turler: [], gruplar: [] } })
  })

  it('okuma düşerse 500, önbellek yok ve gövdede ayrıntı yok', async () => {
    durum.dus = true
    agirOku.mockImplementation(async () => {
      if (durum.dus) throw new Error('veritabani-baglanti-parolasi-sizdi')
      return { veri: null, eksik: false }
    })
    const yanit = await GET(istek('lang=tr'))
    expect(yanit.status).toBe(500)
    expect(yanit.headers.get('Cache-Control')).toBe('no-store')
    const govde = await yanit.text()
    expect(govde).toBe('{"durum":"hata"}')
    expect(govde).not.toContain('parola')
  })

  it('oran sınırı aşılınca 429', async () => {
    agirOku.mockResolvedValue({ veri: { modeller: [], urunler: [], turler: [], gruplar: [] }, eksik: false })
    const ip = '203.0.113.77'
    let son = 200
    for (let i = 0; i < 40; i += 1) son = (await GET(istek('lang=tr', ip))).status
    expect(son).toBe(429)
  })
})
