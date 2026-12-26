// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { yaziGetir, yaziOzetleri } from './rehber'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

function yazi(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'y', tenant_id: 'kiraci-1', tur: 'rehber', kod: 'kod', slug_tr: 'slug', slug_en: null, baslik_tr: 'Başlık', baslik_en: null,
    kart_ozeti_tr: 'Özet', kart_ozeti_en: null, raf: 'verimlilik', okuma_dk: 7, guncelleme_tarihi: '2026-12-01', yayin_tarihi: '2026-11-03',
    govde: [{ t: 'md', x: '# Başlık' }], durum: 'yayinda', kaynak: 'ic', ...ozellik,
  }
}

const A = yazi({ id: 'y-a', kod: 'a-yazi', slug_tr: 'a-yazi-slug' })
const B = yazi({ id: 'y-b', kod: 'b-yazi', slug_tr: 'b-yazi-slug', okuma_dk: 12 })
const TASLAK = yazi({ id: 'y-t', kod: 'taslak-yazi', slug_tr: 'taslak', durum: 'taslak' })
const BLOG = yazi({ id: 'y-blog', kod: 'blog-yazi', slug_tr: 'blog', tur: 'blog' })
const tablolar = { icerik_yazi: [B, TASLAK, BLOG, A] }

describe('yaziOzetleri', () => {
  it('yayındaki rehber yazılarını kod sırasıyla, okuma süresi ve güncelleme tarihiyle verir; gövde ve iç kolon yok', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const liste = await yaziOzetleri(istemci)
    expect(liste.map((y) => y.kod)).toEqual(['a-yazi', 'b-yazi'])
    expect(liste[1]).toMatchObject({ okuma_dk: 12, guncelleme_tarihi: '2026-12-01', yayin_tarihi: '2026-11-03' })
    expect(liste[0]).not.toHaveProperty('govde')
    expect(liste[0]).not.toHaveProperty('kaynak')
  })

  it('tek toplu okumadır: yazı başına ayrı sorgu yok', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    await yaziOzetleri(istemci)
    expect(cagrilar).toHaveLength(1)
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { icerik_yazi: { message: 'izin yok', code: '42501' } } })
    await expect(yaziOzetleri(istemci)).rejects.toMatchObject({ tablo: 'icerik_yazi', kod: '42501' })
  })
})

describe('yaziGetir', () => {
  it('kod ile yazıyı gövdesiyle verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await yaziGetir(istemci, 'a-yazi')).toMatchObject({ kod: 'a-yazi', govde: [{ t: 'md', x: '# Başlık' }] })
  })

  it('bilinmeyen kod, taslak ve rehber olmayan yazı null verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await yaziGetir(istemci, 'yok')).toBeNull()
    expect(await yaziGetir(istemci, 'taslak-yazi')).toBeNull()
    expect(await yaziGetir(istemci, 'blog-yazi')).toBeNull()
  })

  it('boş kod sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await yaziGetir(istemci, '')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { icerik_yazi: { message: 'izin yok', code: '42501' } } })
    await expect(yaziGetir(istemci, 'a-yazi')).rejects.toMatchObject({ tablo: 'icerik_yazi', kod: '42501' })
  })
})
