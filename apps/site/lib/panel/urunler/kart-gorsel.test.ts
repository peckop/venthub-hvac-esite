import { describe, expect, it } from 'vitest'

import { GIZLI_AYRINTI, type KayitliIstek, KIRACI, sahteIstemci, type YanitSaglayici } from '@/lib/panel/urun-iliskileri/test-destek'

import { KART_GORSEL_SINIRI, kartGorselleriniCoz, kartGorselleriniOku } from './kart-gorsel'

/** URN-404 (UK-3): ürün kartı fotoğraf önizlemesi okuması. Gerçek Supabase istemcisi, fetch sahte PostgREST (ağ yok). */
const MODEL = 'm1'
const adres = (n: number): string => `https://medya.venthub.com.tr/model/fan-${n}.jpg`
const satir = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ yol: adres(n), alt_tr: `Fan ${n}`, alt_en: null, ...ek })

describe('kartGorselleriniCoz (saf)', () => {
  it('adres Görseller ekranıyla aynı çözücüden geçer (kırpılır, yalnız https); alt metin boşsa null', () => {
    expect(kartGorselleriniCoz([satir(1, { yol: `  ${adres(1)}  `, alt_tr: '  ' })])).toEqual([{ adres: adres(1), altTr: null, altEn: null }])
  })

  it('adresi çözülemeyen (http, boş, şema dışı) satır listelenmez; adres uydurulmaz', () => {
    expect(kartGorselleriniCoz([satir(1, { yol: 'http://medya.venthub.com.tr/a.jpg' }), satir(2, { yol: '' }), satir(3, { yol: 'javascript:alert(1)' }), satir(4)])).toEqual([
      { adres: adres(4), altTr: 'Fan 4', altEn: null },
    ])
  })

  it('bozuk satır ya da dizi olmayan yanıt: null (yarım liste yok)', () => {
    expect(kartGorselleriniCoz([satir(1), { alt_tr: 'x' }])).toBeNull()
    expect(kartGorselleriniCoz({})).toBeNull()
    expect(kartGorselleriniCoz(null)).toBeNull()
  })
})

describe('kartGorselleriniOku', () => {
  const calis = (saglayici: YanitSaglayici) => {
    const istekler: KayitliIstek[] = []
    return { istemci: sahteIstemci(saglayici, istekler), istekler }
  }

  it('kiracı yoksa hiçbir sorgu atılmaz: yetkisiz', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [] }))
    expect(await kartGorselleriniOku(istemci, null, MODEL)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('tek GET: açık kiracı ve model süzgeci, sıra (sira, id), sınır; iç kolon (kaynak) seçilmez; olcu_cizimi ya da seri_kaydi hiç istenmez', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [satir(1), satir(2)] }))
    const sonuc = await kartGorselleriniOku(istemci, KIRACI, MODEL)
    expect(sonuc).toEqual({ durum: 'tamam', gorseller: [{ adres: adres(1), altTr: 'Fan 1', altEn: null }, { adres: adres(2), altTr: 'Fan 2', altEn: null }] })
    expect(istekler).toHaveLength(1)
    const u = istekler[0]?.adres.searchParams
    expect(istekler[0]?.yontem).toBe('GET')
    expect(u?.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(u?.get('model_id')).toBe(`eq.${MODEL}`)
    expect(u?.get('order')).toBe('sira.asc,id.asc')
    expect(u?.get('limit')).toBe(String(KART_GORSEL_SINIRI))
    expect(u?.get('select')).toBe('yol,alt_tr,alt_en')
  })

  it('görsel yok → bos; hepsinin adresi çözülemezse de bos (yok), okunamadı değil', async () => {
    expect(await kartGorselleriniOku(calis(() => ({ veri: [] })).istemci, KIRACI, MODEL)).toEqual({ durum: 'bos' })
    expect(await kartGorselleriniOku(calis(() => ({ veri: [satir(1, { yol: 'http://x/a.jpg' })] })).istemci, KIRACI, MODEL)).toEqual({ durum: 'bos' })
  })

  it('42501 yetkisiz; ağ hatası, başka kod ve bozuk satır olculemedi; ayrıntı hiçbir çıktıda yok', async () => {
    expect(await kartGorselleriniOku(calis(() => ({ kod: '42501' })).istemci, KIRACI, MODEL)).toEqual({ durum: 'yetkisiz' })
    for (const yanit of [{ ag: true as const }, { kod: 'XX000' }, { veri: [{ alt_tr: 'x' }] }]) {
      const sonuc = await kartGorselleriniOku(calis(() => yanit).istemci, KIRACI, MODEL)
      expect(sonuc).toEqual({ durum: 'olculemedi' })
      expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)
    }
  })
})
